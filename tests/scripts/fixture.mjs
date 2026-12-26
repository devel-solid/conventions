import assert from 'node:assert/strict';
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

export function getWorkspace() {
  return join(import.meta.dirname, '../..');
}

export function fixture(t, { installed = true } = {}) {
  const pnpm = execFileSync('/bin/sh', ['-c', 'command -v pnpm'], {
    encoding: 'utf8',
  }).trim();
  const preload = new URL('./isolate.mjs', import.meta.url);
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'commands-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of [
    'package.json',
    '.nvmrc',
    '.githooks',
    'scripts',
    'install',
  ])
    cpSync(join(getWorkspace(), file), join(root, file), { recursive: true });
  if (installed) {
    symlinkSync(
      join(getWorkspace(), 'node_modules'),
      join(root, 'node_modules'),
    );
    write('pnpm-workspace.yaml', 'verifyDepsBeforeRun: false\n');
  } else {
    cpSync(
      join(getWorkspace(), 'pnpm-workspace.yaml'),
      join(root, 'pnpm-workspace.yaml'),
    );
  }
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

  function run(name, args = [], { env = {}, input = '', mock, commands } = {}) {
    if (commands) mock = import.meta.dirname + '/checkout-commands.mjs';
    const direct = name === './install' || name === './.githooks/pre-push';
    if (!direct) {
      const { scripts } = JSON.parse(
        readFileSync(join(root, 'package.json'), 'utf8'),
      );
      assert.ok(
        Object.hasOwn(scripts, name),
        'Unregistered checkout command ' + name,
      );
    }
    return spawnSync(
      direct ? name : 'pnpm',
      direct ? args : ['--silent', name, ...args],
      {
        cwd: root,
        encoding: 'utf8',
        input,
        timeout: 15000,
        env: {
          HOME: root,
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
