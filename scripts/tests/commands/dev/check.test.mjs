import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';

const gates = ['typecheck', 'format-check', 'test', 'check-resources'].map(
  (name) => 'pnpm run dev:' + name,
);
const skill = '.agents/skills/conventions-publish/SKILL.md';
const workflow = '.github/workflows/check.yml';

function checkout(t) {
  const { run, write, root } = fixture(t);
  write(workflow, 'jobs: {verify: {steps: [{run: "pnpm run dev:check"}]}}');
  write(skill, '```text\nnode scripts/legacy.mjs\n```\n');
  write('.agents/skills/foreign/SKILL.md', '`node scripts/foreign.mjs`');
  const check = (fail) =>
    run('dev:check', [], {
      commands: Object.fromEntries(
        gates.map((cmd) => [cmd, cmd === fail ? 7 : 0]),
      ),
    });
  function reject(path, code, reason) {
    const target = root + '/' + path;
    const original = existsSync(target) && readFileSync(target);
    write(path, code);
    const result = check();
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, reason);
    assert.equal(result.stdout, '');
    if (original) write(path, original);
    else rmSync(target);
  }
  return { write, check, reject };
}

test('a valid catalog reaches checks in order and stops at the first failure', (t) => {
  const { check } = checkout(t);
  for (const fail of [...gates, undefined]) {
    const result = check(fail);
    assert.equal(result.status, fail ? 7 : 0, result.stderr);
    assert.deepEqual(
      result.stdout.trim().split('\n'),
      fail ? gates.slice(0, gates.indexOf(fail) + 1) : gates,
    );
  }
});

test('each grouped entry has exactly one matching command and prepack only forwards', (t) => {
  const { reject } = checkout(t);
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const edit = (patch, reason) =>
    reject(
      'package.json',
      JSON.stringify({ ...pkg, scripts: { ...pkg.scripts, ...patch } }),
      reason,
    );
  const run = 'node scripts/run.mjs';
  edit({ prepack: run }, /prepack/);
  edit({ 'dev:setup': undefined }, /setup.mjs/);
  edit({ 'dev:setup': 'node scripts/other.mjs' }, /dev:setup/);
  edit({ 'missing:entry': run }, /missing\/entry/);
  edit({ 'dev:split': run }, /group entries/);
  edit({ 'bad:Name': run }, /bad:Name/);
  reject('scripts/commands/dev/extra.mjs', '', /extra.mjs/);
});

test('helper reuse counts unique production imports per function and imports only flow toward product APIs', (t) => {
  const { write, reject, check } = checkout(t);
  const file = 'scripts/helpers/shared.mjs';
  const command = 'scripts/commands/dev/typecheck.mjs';
  reject(command, 'export function f(){}', /only helpers/);
  reject(command, "import './build.mjs'", /forbidden import/);
  reject(file, "import '../commands/dev/build.mjs'", /forbidden import/);
  reject(file, "export * from './format.mjs'", /only helpers/);
  reject(file, 'export const flag = 1', /only helpers/);
  reject(file, 'await import(path)', /static imports/);
  reject(
    'src/bad.mjs',
    "import '../scripts/helpers/format.mjs'",
    /product depends/,
  );
  const imports = "import {f, f as again, g} from '../../helpers/shared.mjs'";
  write(command, imports);
  const second = 'scripts/commands/dev/verify-tools.mjs';
  const original = readFileSync(second, 'utf8');
  write(second, original + "import {g} from '../../helpers/shared.mjs'");
  for (let n = 0; n < 3; n++)
    write('scripts/tests/helpers/use' + n + '.test.mjs', imports);
  const functions = 'export function f(){} export function g(){f()}';
  reject(file, functions, /shared.mjs#f needs two/);
  write(file, functions);
  write(second, original + imports);
  const result = check();
  assert.equal(result.status, 0, result.stderr);
});

test('active integrations reject direct calls and unknown package operations', (t) => {
  const { reject } = checkout(t);
  for (const [path, code] of [
    [skill, '`node scripts/legacy.mjs`'],
    [skill, '```sh\npnpm run retired\n```'],
    ['.githooks/pre-push', 'exec node scripts/hook.mjs'],
    [
      'scripts/commands/dev/typecheck.mjs',
      "run('pnpm',['--silent','run','retired'])",
    ],
    [workflow, 'jobs: {check: {steps: [{run: "node scripts/check.mjs"}]}}'],
    [
      '.github/actions/run/action.yaml',
      'runs: {steps: [{run: "pnpm run old"}]}',
    ],
    [
      'scripts/commands/dev/typecheck.mjs',
      "run(process.execPath,['scripts/legacy.mjs'])",
    ],
  ])
    reject(path, code, /package script|unknown script/);
});
