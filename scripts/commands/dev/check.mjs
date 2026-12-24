import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parsers } from 'prettier/plugins/babel';
import { disk, walk } from '../../../src/cli/helpers/io.mjs';
import { parseMarkdown } from '../../../src/cli/helpers/markdown.mjs';
import {
  DEFAULT_CONVENTIONS,
  PRODUCT_SKILLS,
  TEST_PATH,
} from '../../../src/cli/helpers/product.mjs';
import { parse } from 'yaml';
import { commandPath, localSkills } from '../../helpers/catalog.mjs';
import { run } from '../../helpers/run.mjs';

const read = (file) => readFileSync(file, 'utf8');
// YAML also rejects duplicate keys in the JSON catalog.
const { scripts } = parse(read('package.json'));
const helperPath = /^(scripts|src\/cli)\/helpers\//;
const bindingName = (id) => id.name ?? id.value;
const commands = new Set([
    'src/cli/cli.mjs',
    'src/cli/commands/install.mjs',
    'src/cli/commands/doctor.mjs',
    'src/cli/commands/sync.mjs',
    'src/cli/commands/validate.mjs',
  ]),
  groups = new Set(),
  consumers = new Map(),
  forwarded = new Map(),
  uses = [];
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
function* nodes(node, references) {
  if (node.type.endsWith('Specifier')) return;
  yield node;
  if (node.type === 'Identifier') references?.add(node.name);
  for (const [key, value] of Object.entries(node)) {
    const binding =
      key === 'id' || (!node.computed && (key === 'property' || key === 'key'));
    for (const child of [value].flat())
      if (child?.type) yield* nodes(child, binding ? undefined : references);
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
      file === 'scripts/commands/dev/dogfood.mjs' && first === 'dist/cli.js';
    assert(first === '--test' || dogfood, at + ' must call a package script');
  }
  if (/^exec(Sync)?$/.test(method) && typeof program?.value === 'string')
    invocation(program.value, at);
}

const skills = PRODUCT_SKILLS.map(
  (name) => 'src/templates/skills/' + name + '/',
);
const templates = new Set(
  Object.values(DEFAULT_CONVENTIONS).map(
    (name) => 'src/templates/conventions/' + name,
  ),
);
function inspectModule(file) {
  if (templates.delete(file)) return;
  const script = file.startsWith('scripts/');
  const skill = skills.find((root) => file.startsWith(root));
  const test = /^(scripts\/tests|src\/tests\/(cli|skills))\//.test(file);
  const helper = helperPath.test(file);
  const runner = file === 'scripts/run.mjs',
    automation = script && !test;
  const skillScripts = skill && skill + 'scripts/';
  if (skill && file.endsWith('.md') && !TEST_PATH.test(file)) return;
  assert(
    file.endsWith('.mjs') &&
      (test ||
        (!TEST_PATH.test(file) &&
          (skillScripts
            ? file.startsWith(skillScripts)
            : runner || helper || commands.delete(file)))),
    file + ' missing package entry or unexpected file',
  );
  let tree;
  try {
    tree = parsers.babel.parse(read(file)).program;
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Invalid module ' + file);
    throw error;
  }
  const references = new Set(),
    imports = new Map(),
    aliases = new Map();
  for (const node of nodes(tree, references)) {
    const at = file + ':' + node.loc?.start.line;
    const { type, declaration, specifiers, source } = node;
    if (type.startsWith('Export')) {
      if (automation)
        assert(
          helper && declaration?.type === 'FunctionDeclaration',
          at + ' only helpers may export named functions',
        );
      if (helper) {
        assert(type === 'ExportNamedDeclaration', at + ' use named exports');
        for (const { id } of declaration?.declarations ??
          (declaration ? [declaration] : [])) {
          assert(id.name, at + ' use explicit helper names');
          consumers.set(file + '#' + id.name, new Set());
        }
      }
      if (!source)
        for (const item of specifiers ?? [])
          aliases.set(bindingName(item.exported), item.local.name);
    }
    if (type === 'ImportExpression' || node.callee?.name === 'require') {
      assert(
        (runner && source?.callee?.name === 'pathToFileURL') ||
          file === 'scripts/tests/isolate.mjs' ||
          (file === 'src/cli/cli.mjs' && source?.value === '#engine') ||
          (file === 'src/cli/helpers/load-runtime.mjs' &&
            type === 'ImportExpression' &&
            (source.name === 'url' ||
              source.object?.callee?.name === 'pathToFileURL')),
        at + ' use static imports',
      );
    }
    if (automation && type === 'CallExpression') checkCall(node, file, at);
    if (
      skill &&
      imports.get(node.init?.argument?.callee?.name) ===
        'src/cli/helpers/load-runtime.mjs#loadRuntime'
    ) {
      assert(node.id.properties, at + ' destructure runtime bindings');
      const runtime = skillScripts + 'lib/index.mjs';
      for (const { key, value } of node.id.properties)
        imports.set(value.name, runtime + '#' + key.name);
    }

    if (runner && type === 'ImportDeclaration')
      assert(
        source.value.startsWith('node:') ||
          source.value === './helpers/catalog.mjs',
        at + ' runner must work without dependencies',
      );
    if (!test && source?.value?.startsWith('node:test'))
      assert.fail(at + ' forbidden import ' + source.value);
    if (!/^(?:[./]|file:)/i.test(source?.value)) continue;
    const path = relative(
      '.',
      fileURLToPath(new URL(source.value, pathToFileURL(file))),
    );
    const forbidden = at + ' forbidden import ' + path;
    const allowed = path.startsWith('src/templates/skills/')
      ? test || (skillScripts && path.startsWith(skillScripts))
      : path.startsWith('src/') ||
        (script && path.startsWith('scripts/helpers/'));
    const fixture = script
      ? /^(scripts\/tests|src\/tests\/cli\/helpers)\//
      : /^src\/tests\//;
    assert(
      file !== path &&
        existsSync(path) &&
        (path.includes('/tests/') ? test && fixture.test(path) : allowed),
      forbidden,
    );
    if (test && !path.startsWith('scripts/helpers/')) continue;
    if (type === 'ExportNamedDeclaration') {
      for (const { local, exported } of specifiers) {
        assert(local, at + ' use named exports');
        forwarded.set(
          file + '#' + bindingName(exported),
          path + '#' + bindingName(local),
        );
      }
      continue;
    }
    assert(
      type === 'ImportDeclaration' && specifiers.length,
      at + ' use named imports',
    );
    for (const { imported, local } of specifiers) {
      assert(imported, at + ' use named imports');
      if (!test) imports.set(local.name, path + '#' + bindingName(imported));
    }
  }
  for (const [name, local] of aliases) {
    const key = file + '#' + name;
    if (imports.has(local)) forwarded.set(key, imports.get(local));
    else if (helper) consumers.set(key, new Set());
  }
  for (const [local, key] of imports)
    if (key.startsWith('scripts/') || references.has(local))
      uses.push([file, key]);
}

assert(!disk.info('skills'), 'Move skills/ to src/templates/skills/');
for (const file of [...files('scripts'), ...files('src')]) inspectModule(file);
assert(!templates.size, 'Missing templates ' + [...templates].join(', '));
assert(!commands.size, 'Missing commands ' + [...commands].join(', '));
// Follow named bindings through runtime and barrel exports. Count only the final caller.
for (let [file, key] of uses) {
  const seen = new Set();
  while (forwarded.has(key)) {
    assert(!seen.has(key), 'Circular export ' + key);
    seen.add(key);
    key = forwarded.get(key);
  }
  if (!helperPath.test(key)) continue;
  assert(consumers.has(key), 'Missing helper export ' + key);
  if (!key.startsWith(file + '#')) consumers.get(key).add(file);
}
const unused = [...consumers].filter(([, files]) => files.size < 2);
assert(
  !unused.length,
  unused.map(([key]) => key + ' needs two production importers').join('\n'),
);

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
for (const file of localSkills().flatMap(files)) {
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

run('pnpm', ['run', 'dev:format-check']);
run('pnpm', ['run', 'dev:test']);
run('pnpm', ['run', 'dev:check-resources']);
