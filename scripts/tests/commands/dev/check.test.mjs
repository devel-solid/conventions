import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';

const gates = ['format-check', 'test', 'check-resources'].map(
  (name) => 'pnpm run dev:' + name,
);
const publisher = '.agents/skills/conventions-publish';
const skill = publisher + '/SKILL.md';
const local = '.agents/skills/local';
const command = 'scripts/commands/dev/test.mjs';
const workflow = '.github/workflows/check.yml';
const read = (path) => readFileSync(path, 'utf8');

function checkout(t) {
  const { run, write, root } = fixture(t);
  write(workflow, 'jobs: {verify: {steps: [{run: "pnpm run dev:check"}]}}');
  write(skill, '```text\nnode scripts/legacy.mjs\n```\n');
  const catalog = 'scripts/helpers/catalog.mjs';
  write(catalog, read(catalog).replace(publisher, `${publisher}', '${local}`));
  write(local + '/SKILL.md', '`pnpm run dev:test`');
  write('.agents/skills/openspec/SKILL.md', '`node scripts/foreign.mjs`');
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
  const pass = () => {
    const result = check();
    assert.equal(result.status, 0, result.stderr);
  };
  return { write, check, reject, pass };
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
  const pkg = JSON.parse(read('package.json'));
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
  reject('skills/old/SKILL.md', '', /Move skills/);
});

test('helper reuse counts unique production imports per function and imports only flow toward product APIs', (t) => {
  const { write, reject, pass } = checkout(t);
  const file = 'scripts/helpers/shared.mjs';
  const fixture = 'tests/cli/helpers/memory.mjs';
  write('src/' + fixture, '');
  write('scripts/tests/use.mjs', `import '../../src/${fixture}'`);
  reject(command, `import '../../../src/${fixture}'`, /forbidden import/);
  const product = 'src/cli/helpers/extra.mjs';
  reject(product, `import '../../${fixture}'`, /forbidden import/);
  reject(product, "import 'node:test'", /forbidden import/);
  reject(command, 'export function f(){}', /only helpers/);
  reject(command, "import './build.mjs'", /forbidden import/);
  reject(file, "import '../commands/dev/build.mjs'", /forbidden import/);
  reject(file, "export * from './format.mjs'", /only helpers/);
  reject(file, 'export const flag = 1', /only helpers/);
  reject(file, 'await import(path)', /static imports/);
  reject(
    product,
    "import '../../../scripts/helpers/format.mjs'",
    /forbidden import/,
  );
  for (const path of [
    'src/extra.mjs',
    'src/cli.mjs',
    'src/commands/install.mjs',
    'src/helpers/old.mjs',
    'src/tests/commands/old.test.mjs',
    'src/tests/helpers/old.mjs',
    'src/other/file.mjs',
    'src/tests/engine/old.mjs',
    'src/cli/commands/new.mjs',
    'src/skills/conventions-write/SKILL.md',
    'src/templates/conventions/unknown.md',
    'src/templates/skills/unknown/SKILL.md',
    'src/templates/skills/conventions-build/scripts/tests/helper.mjs',
  ])
    reject(path, '', /unexpected file/);
  const imports = "import {f, f as again, g} from '../../helpers/shared.mjs'";
  write(command, imports);
  const second = 'scripts/commands/dev/verify-tools.mjs';
  const original = read(second);
  write(second, original + "import {g} from '../../helpers/shared.mjs'");
  for (let n = 0; n < 3; n++)
    write('scripts/tests/helpers/use' + n + '.test.mjs', imports);
  const functions = 'export function f(){} export function g(){f()}';
  reject(file, functions, /shared.mjs#f needs two/);
  write(file, functions);
  write(second, original + imports);
  pass();
});

test('product exports need two real callers, including verified skill bindings', (t) => {
  const { write, reject, pass } = checkout(t);
  const shared = 'src/cli/helpers/shared.mjs';
  const skill = 'src/templates/skills/conventions-build/scripts/';
  const runtime = skill + 'lib/index.mjs';
  const define = 'export class Item {} export const limit = new Item()';
  const call = (root) =>
    `import { Item as A, Item as B, limit } from '${root}/helpers/shared.mjs'; new A(); new B(); void limit;`;
  const caller = 'src/cli/commands/sync.mjs';
  const copy = 'src/tests/skills/conventions-build/copy.test.mjs';
  write(caller, read(caller) + call('..'));
  write(copy, call('../../../cli'));
  write('.agents/skills/generated/copy.mjs', call('../../../src/cli'));
  write(
    runtime,
    read(runtime) +
      "\nexport {Item as Alias, limit} from '../../../../../cli/helpers/shared.mjs'",
  );
  reject(shared, define, /shared.mjs#Item needs two/);
  write(shared, define);
  const entry = skill + 'extra.mjs';
  reject(
    entry,
    "import { Item as X,limit } from '../../../../cli/helpers/shared.mjs'; export { X as Alias, limit };",
    /shared.mjs#Item needs two/,
  );
  for (const target of [
    '../../conventions-write/scripts/validate.mjs',
    '../../../../../scripts/helpers/format.mjs',
    '../../../../tests/skills/conventions-build/copy.test.mjs',
  ])
    reject(
      entry,
      "import {validate} from '" + target + "'",
      /forbidden import/,
    );
  const binding = `import {loadRuntime as load} from '../../../../cli/helpers/load-runtime.mjs';
    const { Alias: Maker, limit } = await load(import.meta.url); new Maker();`;
  reject(entry, binding, /shared.mjs#limit needs two/);
  write(entry, binding + 'void limit');
  pass();
  reject(entry, '', /shared.mjs#Item needs two/);
  for (const path of [entry, shared, copy]) write(path, '');
  write(runtime, read(runtime));
  write(caller, read(caller) + define.replaceAll('export ', ''));
  pass();
});

test('active integrations reject direct calls and unknown package operations', (t) => {
  const { reject } = checkout(t);
  for (const [path, code] of [
    [skill, '`node scripts/legacy.mjs`'],
    [local + '/SKILL.md', '`node scripts/commands/dev/test.mjs`'],
    [skill, '```sh\npnpm run retired\n```'],
    ['.githooks/pre-push', 'exec node scripts/hook.mjs'],
    [command, "run('pnpm',['--silent','run','retired'])"],
    [workflow, 'jobs: {check: {steps: [{run: "node scripts/check.mjs"}]}}'],
    [
      '.github/actions/run/action.yaml',
      'runs: {steps: [{run: "pnpm run old"}]}',
    ],
    [command, "run(process.execPath,['scripts/legacy.mjs'])"],
  ])
    reject(path, code, /package script|unknown script/);
});
