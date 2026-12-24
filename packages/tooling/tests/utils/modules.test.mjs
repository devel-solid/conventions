import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkModules } from '../../src/utils/modules.mjs';

const app = {
  name: 'app',
  dependencies: { '@local/library': 'workspace:*' },
};
const lib = {
  name: '@local/library',
  exports: { '.': './src/index.mjs', './testing': './tests/fixture.mjs' },
};
const projects = new Map([
  [app.name, app],
  [lib.name, lib],
]);
function sources(files, pkg = app) {
  return {
    pkg,
    files: new Set(Object.keys(files)),
    read: (file) => files[file],
  };
}
const inspect = (source, file = 'src/index.mjs') =>
  checkModules(
    [sources({ 'src/index.mjs': '', 'tests/fixture.mjs': '', [file]: source })],
    projects,
  );

test('only declared public interfaces cross packages, including in tests', () => {
  inspect("import { read } from '@local/library'");
  inspect("import '@local/library/testing'", 'tests/index.test.mjs');
  inspect("readFileSync('./package.json')");
  inspect("new URL('../package.json', import.meta.url)");
  for (const source of [
    "import '@local/library/src/index.mjs'",
    "export * from '../../library/src/index.mjs'",
    "import('../../library/tests/fixture.mjs')",
    "import.meta.resolve('@local/library/package.json')",
    "require.resolve('@local/library/package.json')",
    "new URL('../../library/src/file.md',import.meta.url)",
    "readFileSync('packages/library/src/file.md')",
    "readFileSync('./packages/library/src/file.md')",
    "readFileSync('../library/package.json')",
    "readdirSync('../library/tests')",
    "import 'undeclared'",
  ]) {
    assert.throws(
      () => inspect(source, 'tests/index.test.mjs'),
      /app\/tests\/index.test.mjs:1/,
    );
  }
  for (const source of [
    "import '@local/library/testing'",
    "import '../tests/fixture.mjs'",
    "import 'node:test'",
  ])
    assert.throws(() => inspect(source), /references/);
});

test('module suites mirror source, fixtures and named resource tests are distinct', () => {
  inspect('', 'tests/index.test.mjs');
  inspect('', 'tests/fixture.mjs');
  inspect(
    '// Resource test: documentation examples',
    'tests/examples.test.mjs',
  );
  assert.throws(() => inspect('', 'tests/sub/index.test.mjs'), /mirror/);
  assert.throws(() => inspect('', 'src/index.test.mjs'), /belongs in tests/);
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

test('declared entry points enforce safe exports and follow import-time effects', () => {
  const files = {
    'src/start.mjs': "export { run } from './read.mjs'",
    'src/read.mjs':
      "import { readFileSync as read } from 'node:fs';\nexport function run() { read('file') }",
    'src/commands/run.mjs': "import { run } from '../start.mjs'; run()",
  };
  for (const exports of ['./src/start.mjs', { './api': './src/start.mjs' }]) {
    const check = (overrides = {}) =>
      checkModules(
        [sources({ ...files, ...overrides }, { ...lib, exports })],
        projects,
      );
    check();
    assert.throws(
      () => check({ 'src/start.mjs': "console.log('startup')" }),
      /library\/src\/start.mjs:1 during import: console.log/,
    );
    assert.throws(
      () => check({ 'src/read.mjs': files['src/read.mjs'] + '\nrun()' }),
      /library\/src\/read.mjs:2 during import: readFileSync/,
    );
    assert.throws(
      () => check({ 'src/read.mjs': 'export const run = [1, 2].map(Number)' }),
      /library\/src\/start.mjs:1 exports run as a shared instance/,
    );
  }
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

test('named imports, aliases and re-exports resolve across workspace packages and cycles', () => {
  function inspectGraph(value) {
    checkModules(
      [
        sources({
          'src/utils/api.mjs':
            "export { shared as result } from '@local/library'",
        }),
        sources(
          {
            'src/index.mjs':
              "import { data as x } from './data.mjs'; const alias = x; export { alias as shared }; export const count = 1",
            'src/data.mjs':
              "import { count } from './index.mjs'; export const data = " +
              value,
          },
          lib,
        ),
      ],
      projects,
    );
  }
  for (const value of ['() => count', 'class C {}', '42']) inspectGraph(value);
  assert.throws(
    () => inspectGraph('Object.freeze({})'),
    /app\/src\/utils\/api.mjs:1 exports result as a shared instance/,
  );
  checkModules(
    [
      sources({
        'src/utils/a.mjs': "export { b as a } from './b.mjs'",
        'src/utils/b.mjs': "export { a as b } from './a.mjs'",
      }),
    ],
    projects,
  );
});

test('shared package sources and reusable fixtures outside utils obey the same rules', () => {
  const bad = 'export const data = []';
  const shared = { name: '@devel-solid/conventions-utils' };
  assert.throws(
    () => checkModules([sources({ 'src/index.mjs': bad }, shared)], projects),
    /conventions-utils\/src\/index.mjs:1 exports data/,
  );
  for (const file of [
    'tests/archive.mjs',
    'tests/commands/ci/workflow.mjs',
    'tests/utils/setup.mjs',
  ])
    assert.throws(() => inspect(bad, file), /exports data/);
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
    'tests/utils/io.test.mjs':
      "import { test } from 'node:test'; test('suite', () => {})",
    'tests/preload.mjs': 'process.on("exit", handler)',
  };
  checkModules([sources(files)], projects);
  files['src/utils/api.mjs'] = "export { run } from '../commands/run.mjs'";
  files['src/commands/run.mjs'] =
    "export function run() {}\nconsole.log('started')";
  assert.throws(
    () => checkModules([sources(files)], projects),
    /app\/src\/commands\/run.mjs:2 during import: console.log/,
  );
});
