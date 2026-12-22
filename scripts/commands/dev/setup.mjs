import { spawnSync } from 'node:child_process';
import { checkHooks, checkPnpm, git } from '../../helpers/checkout.mjs';
import { run } from '../../helpers/run.mjs';

let failure = 'Setup prerequisites failed.';
try {
  if (![22, 24, 26].includes(Number(process.versions.node.split('.')[0])))
    throw new Error('Install Node.js 22, 24, or 26.');
  if (spawnSync('git', ['--version']).status !== 0)
    throw new Error('Install Git and make it available on PATH.');
  checkPnpm();
  const config = spawnSync('git', ['config', '--get', 'core.hooksPath'], {
    encoding: 'utf8',
  });
  if (![0, 1].includes(config.status))
    throw Object.assign(
      new Error('Unable to read the Git hooks configuration.'),
      { status: config.status },
    );
  if (config.status === 0 && config.stdout.trim() !== '.githooks')
    throw new Error('Resolve the custom core.hooksPath before setup.');
  checkHooks(process.cwd(), git, config.status === 1);

  failure =
    'Dependency installation failed. Hook configuration and checks were not run.';
  run('pnpm', ['ci', '--prod=false']);
  failure =
    'Dependencies installed. Hook configuration failed and checks were not run.';
  run('git', ['config', '--local', 'core.hooksPath', '.githooks']);
  checkHooks(process.cwd(), git);
  failure = 'Dependencies installed and hook configured, but checks failed.';
  run('pnpm', ['run', 'dev:check']);
  console.log(
    'Setup complete. Dependencies installed, hook configured and checks passed.',
  );
} catch (error) {
  console.error(failure, error.message);
  process.exitCode = error.status || (error.status === null ? 1 : 2);
}
