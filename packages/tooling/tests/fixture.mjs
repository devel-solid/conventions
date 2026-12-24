import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const config = 'packages: [automation]\nverifyDepsBeforeRun: error\n';

export function getWorkspace(pnpm = 'pnpm') {
  return execFileSync(pnpm, ['--workspace-root', 'prefix'], {
    encoding: 'utf8',
  }).trim();
}

export function fixture(t) {
  const pnpm = execFileSync('/bin/sh', ['-c', 'command -v pnpm'], {
    encoding: 'utf8',
  }).trim();
  const workspace = getWorkspace(pnpm);
  const tooling = JSON.parse(readFileSync('package.json', 'utf8'));
  const preload = new URL('./isolate.mjs', import.meta.url);
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'commands-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of ['package.json', '.nvmrc', '.githooks'])
    cpSync(join(workspace, file), join(root, file), { recursive: true });
  const dir = join(root, 'automation');
  mkdirSync(dir);
  cpSync('src', join(dir, 'src'), { recursive: true });
  write('automation/package.json', JSON.stringify(tooling));
  write('pnpm-workspace.yaml', config.replace('error', 'false'));
  function write(file, text, mode = 0o644) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, { mode });
    return path;
  }
  const bin = join(root, 'bin');
  mkdirSync(bin);
  symlinkSync('/bin/sh', join(bin, 'sh'));
  symlinkSync(process.execPath, join(bin, 'node'));
  symlinkSync(pnpm, join(bin, 'pnpm'));

  function run(
    name,
    args = [],
    { env = {}, input = '', mock, commands, bootstrap, hook, direct } = {},
  ) {
    if (commands) mock = import.meta.dirname + '/commands/checkout-tools.mjs';
    const flags = ['--silent'];
    if (bootstrap) flags.push('--filter', tooling.name, '--fail-if-no-match');
    const executable = Object.hasOwn(tooling.bin, name);
    if (executable) {
      const target = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
        .bin[name];
      const shim = join(root, 'node_modules/.bin', name);
      mkdirSync(dirname(shim), { recursive: true });
      rmSync(shim, { force: true });
      symlinkSync(join(dir, target), shim);
    }
    return spawnSync(
      hook ? './.githooks/pre-push' : direct ? 'node' : 'pnpm',
      hook
        ? args
        : direct
          ? [join(dir, tooling.scripts[name].slice('node '.length)), ...args]
          : [...flags, executable ? 'exec' : 'run', name, ...args],
      {
        cwd: root,
        encoding: 'utf8',
        input,
        timeout: 15000,
        env: {
          HOME: root,
          ...(bootstrap && { PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN: 'false' }),
          ...(direct && { INIT_CWD: root }),
          PATH: bin,
          NODE_OPTIONS: '--import=' + preload,
          COMMANDS: JSON.stringify(commands),
          MOCK: mock ? pathToFileURL(mock).href : '',
          ...env,
        },
      },
    );
  }
  return { root, write, run };
}
