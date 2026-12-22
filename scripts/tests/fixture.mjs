import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const pnpm = execFileSync('/bin/sh', ['-c', 'command -v pnpm'], {
  encoding: 'utf8',
}).trim();
const preload = new URL('./isolate.mjs', import.meta.url);

export function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'commands-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of [
    'package.json',
    '.nvmrc',
    '.githooks',
    'scripts/run.mjs',
    'scripts/commands',
    'scripts/helpers',
    'src',
  ])
    cpSync(file, join(root, file), {
      recursive: true,
      filter: (path) => !path.endsWith('.test.mjs'),
    });
  mkdirSync(join(root, 'node_modules'));
  for (const name of ['esbuild', 'prettier', 'remark-parse', 'unified', 'yaml'])
    symlinkSync(
      resolve('node_modules', name),
      join(root, 'node_modules', name),
    );
  write('pnpm-workspace.yaml', 'verifyDepsBeforeRun: false\n');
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
    { env = {}, input = '', mock, commands, bootstrap, silent, hook } = {},
  ) {
    const flags = silent ? ['--silent'] : [];
    if (commands) mock = import.meta.dirname + '/commands/checkout-tools.mjs';
    return spawnSync(
      hook ? './.githooks/pre-push' : 'pnpm',
      hook ? args : [...flags, 'run', name, ...args],
      {
        cwd: root,
        encoding: 'utf8',
        input,
        timeout: 15000,
        env: {
          HOME: root,
          ...(bootstrap && { PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN: 'false' }),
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
