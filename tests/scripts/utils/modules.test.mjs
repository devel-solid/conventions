import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkModules,
  checkSkillTests,
} from '../../../scripts/utils/modules.mjs';

const app = {
  name: 'app',
  devDependencies: { prettier: '3.9.10' },
};

function inspectFiles(files) {
  return checkModules(app, new Set(Object.keys(files)), (file) => files[file]);
}

function inspect(source, file = 'src/index.mjs') {
  inspectFiles({
    'src/index.mjs': '',
    'scripts/dev/check.mjs': '',
    'tests/src/fixture.mjs': '',
    [file]: source,
  });
}

test('product stays independent of scripts and tests while scripts can consume the product', () => {
  inspect("import { parsers } from 'prettier/plugins/babel'");
  inspect("import '../../src/index.mjs'", 'scripts/dev/check.mjs');
  assert.throws(
    () => inspect("spawnSync('pnpm',['dev:check'])"),
    /invalid command dev:check/,
  );
  inspect("readFileSync('./package.json')");
  inspect("new URL('../package.json', import.meta.url)");
  for (const source of [
    "import '@devel-solid/conventions-utils'",
    "export * from '../scripts/dev/check.mjs'",
    "import('../tests/src/fixture.mjs')",
    "import.meta.resolve('../scripts/dev/check.mjs')",
    "require.resolve('../scripts/dev/check.mjs')",
    "new URL('../scripts/dev/check.mjs',import.meta.url)",
    "readFileSync('packages/library/src/file.md')",
    "readFileSync('./packages/library/src/file.md')",
    "readFileSync('../library/package.json')",
    "readdirSync('../library/tests')",
    "import 'undeclared'",
    "import 'node:test'",
  ]) {
    assert.throws(() => inspect(source), /app\/src\/index.mjs:1 references/);
  }
  assert.throws(
    () =>
      inspect("import '../../tests/src/fixture.mjs'", 'scripts/dev/check.mjs'),
    /references/,
  );
  assert.throws(
    () =>
      inspect(
        "import '@devel-solid/conventions-utils/testing'",
        'tests/src/index.test.mjs',
      ),
    /without a dependency/,
  );
});

test('module suites mirror source, fixtures and named resource tests are distinct', () => {
  inspect('', 'tests/src/index.test.mjs');
  inspect('', 'tests/scripts/dev/check.test.mjs');
  inspect('', 'tests/src/fixture.mjs');
  inspect(
    '// Resource test: documentation examples',
    'tests/scripts/examples.test.mjs',
  );
  assert.throws(() => inspect('', 'tests/src/sub/index.test.mjs'), /mirror/);
  assert.throws(
    () => inspect('', 'tests/scripts/sub/index.test.mjs'),
    /mirror/,
  );
  assert.throws(() => inspect('', 'tests/index.test.mjs'), /belongs in tests/);
  assert.throws(() => inspect('', 'src/index.test.mjs'), /belongs in tests/);
});

test('each skill needs its own mirrored suite', () => {
  const files = [
    'tests/src/skills/write/scripts/runtime.test.mjs',
    'tests/src/skills/review/fixture.mjs',
    'tests/src/utils/review.test.mjs',
  ];
  checkSkillTests(files, ['write']);
  assert.throws(
    () => checkSkillTests(files, ['write', 'review']),
    /Missing test suite for review/,
  );
});

test('utility syntax errors include the file name', () => {
  for (const source of ['const a = ;', 'let a; let a;'])
    assert.throws(
      () => inspect(source, 'src/utils/broken.mjs'),
      /src\/utils\/broken.mjs:/,
    );
});

test('retired directories and module references fail independently of resolution', () => {
  for (const file of ['src/helpers/a.mjs', 'tests/helpers/data.json'])
    assert.throws(() => inspect('', file), {
      message: 'app/' + file + ' belongs in utils',
    });
  for (const source of [
    "import './helpers/a.mjs'",
    "export { x } from './helpers/a.mjs'",
    "async function run() { return import('./helpers/a.mjs') }",
    'import(`./%68elpers/a.mjs`)',
    "require.resolve('./helpers/a.mjs')",
  ])
    assert.throws(
      () => inspect('\n' + source),
      /app\/src\/index.mjs:2 references .* instead of utils/,
    );
  inspect(
    "const example = \"import './helpers/a.mjs'\"; readFileSync('100%.txt')",
  );
});

const utility = (source) => inspect(source, 'src/utils/example.mjs');

test('utility exports follow imported declarations and their import-time effects', () => {
  const files = {
    'src/utils/start.mjs': "export { run } from '../read.mjs'",
    'src/read.mjs':
      "import { readFileSync as read } from 'node:fs';\nexport function run() { read('file') }",
    'src/commands/run.mjs': "import { run } from '../utils/start.mjs'; run()",
  };
  const check = (read) => inspectFiles({ ...files, 'src/read.mjs': read });
  const source = files['src/read.mjs'];
  check(source);
  assert.throws(
    () => check(source + '\nrun()'),
    /src\/read.mjs:2 during import: readFileSync/,
  );
  assert.throws(
    () => check('export const run = [1, 2].map(Number)'),
    /utils\/start.mjs:1 exports run as a shared instance/,
  );
});

test('freezing a primitive preserves its value and mapping a literal array creates a new array', () => {
  for (const literal of ['1', 'true', 'null', '1n', '"value"', '`label`'])
    utility('export const value = Object.freeze(' + literal + ')');
  utility('const count = 1; export const number = Object.freeze(count)');
  utility('export const create = () => [1, 2].map(Number)');
  for (const value of [
    'items.map(Number)',
    'items["map"](Number)',
    'Object.freeze(items)',
    'Object.freeze(/a/)',
  ])
    assert.throws(
      () => utility('const items = [1, 2]; export const data = ' + value),
      /exports data as a shared instance/,
    );
});

test('utilities expose named behavior and primitive computations, keeping instances private', () => {
  utility(`
    const data = Object.freeze({}), pattern = /a/, cache = new Map();
    const format = (text) => text.repeat(2);
    export const header = 'prefix' + JSON.stringify(data), label = format('label');
    export const matches = text => pattern.test(text);
    export const { count } = { count: 2 };
    export async function create() { return { cache: new Map(cache) }; }
    export class Adapter {}
    export { format as repeat };
  `);
  for (const value of [
    '{}',
    '[]',
    '/a/',
    'new Map()',
    'new Set()',
    'new Adapter()',
    'Object.freeze([])',
    'Promise.resolve(1)',
    'Buffer.from([])',
  ])
    assert.throws(
      () => utility('\nexport const shared = ' + value),
      /app\/src\/utils\/example.mjs:2 exports shared as a shared instance/,
    );
  assert.throws(
    () => utility('export default function run() {}'),
    /explicit named exports/,
  );
  assert.throws(() => utility('export let x = 1'), /exports x .*mutable/);
  assert.throws(
    () => utility('var options = 1; export { options as x }'),
    /exports x .*mutable/,
  );
});

test('explicit factories are legal, shared results and direct getters are not', () => {
  utility(
    'const make = () => ({}); export { make }; export const fresh = () => make()',
  );
  for (const source of [
    'const make = () => ({}); export const data = make()',
    'export const data = (async () => 1)()',
    'const shared = new Map(); export function data() { return shared }',
    'const shared = Object.freeze([]); export const data = () => shared',
    'export const data = flag ? [] : null',
    'const source = { list: [] }; export const { list: data } = source',
    'export const [data] = [new Map()]',
  ])
    assert.throws(() => utility(source), /exports data as a shared instance/);
});

test('named imports, aliases and re-exports resolve across local modules and cycles', () => {
  function inspectGraph(value) {
    inspectFiles({
      'src/utils/api.mjs': "export { shared as result } from '../index.mjs'",
      'src/index.mjs':
        "import { data as x } from './data.mjs'; const alias = x; export { alias as shared }; export const count = 1",
      'src/data.mjs':
        "import { count } from './index.mjs'; export const data = " + value,
    });
  }
  for (const value of ['() => count', 'class C {}', '42']) inspectGraph(value);
  assert.throws(
    () => inspectGraph('Object.freeze({})'),
    /app\/src\/utils\/api.mjs:1 exports result as a shared instance/,
  );
  inspectFiles({
    'src/utils/a.mjs': "export { b as a } from './b.mjs'",
    'src/utils/b.mjs': "export { a as b } from './a.mjs'",
  });
});

test('repository utilities and reusable fixtures obey the same rules', () => {
  for (const file of [
    'scripts/utils/example.mjs',
    'tests/src/archive.mjs',
    'tests/scripts/ci/workflow.mjs',
    'tests/src/utils/setup.mjs',
  ])
    assert.throws(
      () => inspect('export const data = []', file),
      /exports data/,
    );
});

test('programs start on execution and cannot be imported or re-exported', () => {
  const entry = 'scripts/dev/check.mjs';
  const files = {
    [entry]: "import { read } from '../utils/input.mjs'; read()",
    'scripts/utils/input.mjs': "export function read(){console.log('ok')}",
  };
  inspectFiles(files);
  for (const source of [
    'export default 1',
    'export function run(){}',
    "export * from '../utils/input.mjs'",
  ])
    assert.throws(
      () => inspectFiles({ ...files, [entry]: source }),
      /must not export/,
    );
  assert.throws(
    () => inspectFiles({ ...files, [entry]: 'import(name)' }),
    /literal import path/,
  );
  assert.throws(
    () =>
      inspectFiles({
        ...files,
        'tests/scripts/test.mjs':
          "import(new URL('../../scripts/dev/check.mjs',import.meta.url))",
      }),
    /literal import path/,
  );
  for (const caller of [
    'scripts/ci/plan.mjs',
    'scripts/utils/input.mjs',
    'tests/scripts/example.mjs',
    'src/commands/check.mjs',
  ]) {
    const path = caller.startsWith('scripts/')
      ? '../dev/check.mjs'
      : '../../scripts/dev/check.mjs';
    for (const source of [
      "import '" + path + "'",
      "import('" + path + "')",
      "export * from '" + path + "'",
      "export { run } from '" + path + "'",
    ])
      assert.throws(
        () => inspectFiles({ ...files, [caller]: source }),
        /references .*check.mjs|must not export/,
      );
  }
  assert.throws(
    () =>
      inspectFiles({
        ...files,
        [entry]: "import * as api from '../utils/input.mjs'",
      }),
    /named imports/,
  );
  assert.throws(
    () =>
      inspectFiles({
        ...files,
        'scripts/utils/input.mjs': "console.log('started')",
      }),
    /during import/,
  );
  assert.throws(
    () =>
      inspectFiles({
        ...files,
        'src/index.mjs': "import { read } from '../scripts/utils/input.mjs'",
      }),
    /references/,
  );
});

test('import-time effects include static initialization and calls through aliases', () => {
  for (const [source, operation] of [
    ["import 'node:fs'", 'side-effect import node:fs'],
    [
      "import { readFileSync as read } from 'node:fs'; const bytes = read('file')",
      'readFileSync',
    ],
    ["import * as io from 'node:fs'; io.readFileSync('file')", 'readFileSync'],
    ["const setup = () => process.chdir('.'); setup()", 'process.chdir'],
    ["class C { static data = fetch('url') }", 'fetch'],
    ["class C { static { process.on('exit', fn) } }", 'process.on'],
    ['class C { [console.log()]() {} }', 'console.log'],
    ["const result = (() => spawnSync('tool'))()", 'spawnSync'],
    ["process.env.EXAMPLE = 'value'", 'process.env.EXAMPLE'],
    ['setTimeout(run, 0)', 'setTimeout'],
  ])
    assert.throws(() => utility('\n' + source), {
      message: 'app/src/utils/example.mjs:2 during import: ' + operation,
    });
});

test('utility imports follow dependencies but explicit calls and entry points remain legal', () => {
  const files = {
    'src/utils/io.mjs': `
      import { readFileSync } from 'node:fs';
      export function run(path = process.cwd()) { readFileSync(path); }
      export class Reader {
        bytes = readFileSync('file');
        static read() { return readFileSync('file'); }
      }
    `,
    'src/commands/run.mjs': "import { run } from '../utils/io.mjs'; run()",
    'tests/src/utils/io.test.mjs':
      "import { test } from 'node:test'; test('suite', () => {})",
    'tests/scripts/preload.mjs': 'process.on("exit", handler)',
  };
  inspectFiles(files);
  files['src/utils/api.mjs'] = "export { run } from '../commands/run.mjs'";
  files['src/commands/run.mjs'] =
    "export function run() {}\nconsole.log('started')";
  assert.throws(
    () => inspectFiles(files),
    /app\/src\/commands\/run.mjs:2 during import: console.log/,
  );
});
