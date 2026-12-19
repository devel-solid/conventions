import { checkHooks } from './checkout-hooks.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

export function setup({
  run = spawnSync,
  io,
  nodeVersion = process.versions.node,
  pnpmVersion = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  ).engines.pnpm,
  log = console.log,
  error = console.error,
} = {}) {
  if (![22, 24, 26].includes(Number(nodeVersion.split('.')[0]))) {
    error('Install Node.js 22, 24, or 26, then run node scripts/setup.mjs.');
    return 2;
  }
  const invoke = (command, args, capture = false) =>
    run(command, args, {
      cwd: root,
      stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
      encoding: 'utf8',
    });
  if (invoke('git', ['--version']).status !== 0) {
    error('Install Git and make its executable available on PATH.');
    return 2;
  }
  const version = invoke('pnpm', ['--version'], true);
  if (version.status !== 0 || version.stdout.trim() !== pnpmVersion) {
    error(
      `Install pnpm@${pnpmVersion} and make pnpm available on PATH, then rerun setup.`,
    );
    return 2;
  }
  const configured = invoke('git', ['config', '--get', 'core.hooksPath'], true);
  if (configured.status !== 0 && configured.status !== 1) {
    error('Unable to read the Git hooks configuration.');
    return configured.status ?? 1;
  }
  if (configured.status === 0 && configured.stdout.trim() !== '.githooks') {
    error(
      'A custom core.hooksPath is already configured. Resolve it before running setup; it was not changed.',
    );
    return 2;
  }

  const git = (args) => {
    const result = invoke('git', args, true);
    if (result.status !== 0)
      throw new Error('Unable to resolve the Git hooks directory.');
    return result.stdout.trimEnd();
  };
  try {
    checkHooks(root, git, io, configured.status === 1);
  } catch (e) {
    error(e.message);
    return 2;
  }

  log('Installing dependencies from the frozen lockfile...');
  const install = invoke('pnpm', ['ci', '--prod=false']);
  if (install.status !== 0) {
    error(
      'Dependency installation failed; hook configuration and checks were not run.',
    );
    return install.status ?? 1;
  }
  const hook = invoke('git', [
    'config',
    '--local',
    'core.hooksPath',
    '.githooks',
  ]);
  if (hook.status !== 0) {
    error(
      'Dependencies installed, but Git pre-push hook configuration failed; checks were not run.',
    );
    return hook.status ?? 1;
  }
  try {
    checkHooks(root, git, io);
  } catch (e) {
    error('Dependencies installed. ' + e.message);
    return 2;
  }
  log('Git pre-push hook configured in .githooks. Running checks...');
  const checks = invoke('pnpm', ['run', 'check']);
  if (checks.status !== 0) {
    error(
      'Dependencies installed and hook configured, but checks failed. Fix the reported errors and rerun setup.',
    );
    return checks.status ?? 1;
  }
  log(
    'Setup complete: dependencies installed, Git pre-push hook configured, and checks passed.',
  );
  return 0;
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  process.exitCode = setup();
}
