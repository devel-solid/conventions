import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parsers } from 'prettier/plugins/babel';
import { disk, walk } from '../../../src/io.mjs';
import { parseMarkdown } from '../../../src/markdown.mjs';
import { parse } from 'yaml';
import { commandPath } from '../../helpers/catalog.mjs';
import { run } from '../../helpers/run.mjs';

const read = (file) => readFileSync(file, 'utf8');
// YAML also rejects duplicate keys in the JSON catalog.
const { scripts } = parse(read('package.json'));
const commands = new Set(),
  groups = new Set(),
  exports = new Set(),
  consumers = new Map();
assert.equal(
  scripts.prepack,
  'pnpm run dev:build',
  'package.json prepack must forward to dev:build',
);
let last;
for (const name of Object.keys(scripts)) {
  if (name !== 'prepack') commands.add(commandPath(scripts, name));
  const [group] = name.split(':');
  assert(
    last === group || !groups.has(group),
    'package.json group entries for ' + group,
  );
  groups.add(group);
  last = group;
}
assert(Object.hasOwn(scripts, 'dev:build'), 'Missing dev:build');

function invocation(text, at) {
  assert(
    !/(?:^|[\s"'(;&|`])(?:node(?:js)?(?:\s|$)|[^\s]*scripts\/[^\s]+\.[cm]?js\b)/m.test(
      text,
    ),
    at + ' must call a package script',
  );
  for (const [, run, name] of text.matchAll(
    /\bpnpm[ \t]+(?:--?\S+[ \t]+)*(?:(run)[ \t]+["']?)?([^\s"'`);|&]+)/g,
  )) {
    if (
      !run &&
      /^(?:ci|version|view|pack|publish|add|bin|list|--version)$/.test(name)
    )
      continue;
    assert(
      run && name !== 'prepack' && Object.hasOwn(scripts, name),
      at + ' unknown script ' + name,
    );
  }
}

function files(root) {
  const paths = walk(disk, process.cwd(), root);
  assert(paths.length, 'Missing or empty directory ' + root);
  return paths;
}

// Both Babel and Markdown expose typed nodes. Skip source locations and other metadata.
function* nodes(node) {
  yield node;
  for (const child of Object.values(node)) {
    if (Array.isArray(child)) {
      for (const item of child) if (item?.type) yield* nodes(item);
    } else if (child?.type) yield* nodes(child);
  }
}

function checkCall(node, file, at) {
  const [program, args] = node.arguments;
  const method = node.callee.name ?? node.callee.property?.name;
  if (program?.value === 'pnpm' || method === 'pnpm') {
    const values = (program?.value === 'pnpm' ? args : program)?.elements;
    if (values)
      invocation('pnpm ' + values.map((arg) => arg?.value).join(' '), at);
  }
  if (program?.value === 'node' || program?.property?.name === 'execPath') {
    const first = args?.elements?.[0]?.value;
    const dogfood =
      file === 'scripts/commands/dev/dogfood.mjs' &&
      [
        'dist/cli.js',
        '.agents/skills/conventions-build/scripts/build-agents.mjs',
      ].includes(first);
    assert(first === '--test' || dogfood, at + ' must call a package script');
  }
  if (/^exec(Sync)?$/.test(method) && typeof program?.value === 'string')
    invocation(program.value, at);
}

function inspectModule(file) {
  const product = file.startsWith('src/');
  const test = file.startsWith('scripts/tests/');
  const helper = file.startsWith('scripts/helpers/');
  const runner = file === 'scripts/run.mjs';
  if (!product)
    assert(
      file.endsWith('.mjs') &&
        (runner || test || helper || commands.delete(file)),
      file + ' missing package entry or unexpected file',
    );
  const parser = file.endsWith('.ts') ? parsers['babel-ts'] : parsers.babel;
  const production = !product && !test;
  let tree;
  try {
    tree = parser.parse(read(file)).program;
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Invalid module ' + file);
    throw error;
  }
  for (const node of nodes(tree)) {
    const at = file + ':' + node.loc?.start.line;
    if (production && node.type.startsWith('Export')) {
      assert(
        helper &&
          node.type === 'ExportNamedDeclaration' &&
          node.declaration?.type === 'FunctionDeclaration',
        at + ' only helpers may export named functions',
      );
      exports.add(file + '#' + node.declaration.id.name);
    }
    if (
      !product &&
      (node.type === 'ImportExpression' || node.callee?.name === 'require')
    )
      assert(
        (runner && node.source?.callee?.name === 'pathToFileURL') ||
          file === 'scripts/tests/isolate.mjs',
        at + ' use static imports',
      );
    if (production && node.type === 'CallExpression') checkCall(node, file, at);

    const source = node.source?.value;
    if (runner && node.type === 'ImportDeclaration')
      assert(
        source.startsWith('node:') || source === './helpers/catalog.mjs',
        at + ' runner must work without dependencies',
      );
    if (typeof source !== 'string' || !/^(?:[./]|file:)/i.test(source))
      continue;
    const path = relative(
      '.',
      fileURLToPath(new URL(source, pathToFileURL(file))),
    );
    if (product) {
      assert(!path.startsWith('scripts/'), at + ' product depends on ' + path);
      continue;
    }
    const shared = path.startsWith('scripts/helpers/');
    assert(
      node.type === 'ImportDeclaration' &&
        path !== file &&
        existsSync(path) &&
        (shared ||
          (!runner && path.startsWith('src/')) ||
          (test && /^(scripts\/tests|tests\/unit\/helpers)\//.test(path))),
      at + ' forbidden import ' + path,
    );
    if (!shared) continue;
    assert(node.specifiers.length, at + ' use named imports');
    for (const { type, imported } of node.specifiers) {
      assert.equal(type, 'ImportSpecifier', at + ' use named imports');
      if (test) continue;
      const key = path + '#' + (imported.name ?? imported.value);
      if (!consumers.has(key)) consumers.set(key, new Set());
      consumers.get(key).add(file);
    }
  }
}

for (const file of [...files('scripts'), ...files('src')]) inspectModule(file);
assert(!commands.size, 'Missing commands ' + [...commands].join(', '));
for (const key of exports)
  assert(
    consumers.get(key)?.size >= 2,
    key + ' needs two production importers',
  );
for (const key of consumers.keys())
  assert(exports.has(key), 'Missing helper export ' + key);

for (const file of files('.githooks')) invocation(read(file), file);
for (const file of files('.github').filter((f) =>
  /\/(workflows\/[^/]+|action)\.ya?ml$/.test(f),
)) {
  const action = parse(read(file), { maxAliasCount: 0 });
  for (const job of Object.values(action.jobs ?? { runs: action.runs })) {
    for (const step of job.steps ?? []) {
      const shell =
        step.shell ?? job.defaults?.run?.shell ?? action.defaults?.run?.shell;
      assert(
        !/^node\b/.test(shell) &&
          !step.uses?.startsWith('actions/github-script@'),
        file + ' inline JavaScript',
      );
      if (step.run) invocation(step.run, file);
    }
  }
}
for (const file of files('.agents/skills/conventions-publish')) {
  assert(file.endsWith('.md'), file + ' move executable support into scripts');
  for (const node of nodes(parseMarkdown(read(file)))) {
    if (
      node.type === 'inlineCode' ||
      (node.type === 'code' && !['text', 'markdown'].includes(node.lang)) ||
      (node.type === 'text' && /^\s*(?:node|pnpm)\s/.test(node.value))
    )
      invocation(node.value, file);
  }
}

run('pnpm', ['run', 'dev:typecheck']);
run('pnpm', ['run', 'dev:format-check']);
run('pnpm', ['run', 'dev:test']);
run('pnpm', ['run', 'dev:check-resources']);
