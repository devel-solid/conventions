import {
  NOTICES,
  DISTRIBUTED_SUPPORT,
  PRODUCT_SKILLS,
} from '../../../src/cli/helpers/product.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  packageAssets,
  prepareResources,
} from '../../helpers/package-assets.mjs';
import { frontmatter } from '../../../src/cli/helpers/markdown.mjs';
import { execute } from '../../../src/cli/helpers/runtime.mjs';
import { memory } from '../../../src/tests/cli/helpers/memory.mjs';
import { resources as fixtures } from '../../../src/tests/cli/helpers/operations.mjs';
import { validateProductResources } from '../../../src/cli/commands/install.mjs';

const pkg = { name: '@devel-solid/conventions', version: '0.6.0' };
const template = 'src/templates/conventions/conventions-cli.md';
const entry = 'src/templates/skills/conventions-write/SKILL.md';
const invalid = { code: 'PACKAGE_RESOURCE', exitCode: 3 };
const support = (id) =>
  DISTRIBUTED_SUPPORT[id].filter((file) => file !== NOTICES);
const source = (extra = '') =>
  `---\nname: conventions-write\ndescription: Write useful project instructions.\n${extra}---\nBody\n`;

function sources() {
  const state = memory();
  const { root, io, put } = state;
  for (const [file, bytes] of Object.entries(fixtures.conventions))
    put('src/templates/conventions/' + file, bytes);
  for (const id of PRODUCT_SKILLS) {
    const path = 'src/templates/skills/' + id;
    put(path + '/SKILL.md', source().replace('conventions-write', id));
    put(path + '/references/example.md', 'Support content\n');
    for (const file of support(id)) put(path + '/' + file, 'Support\n');
  }
  return {
    ...state,
    prepare: (metadata = pkg) => prepareResources(root, metadata, io),
  };
}

test('assembly includes all declared trees and stamps derived metadata without editing sources', () => {
  const { prepare, put, text, writes } = sources();
  const input = source('license: MIT\nmetadata:\n  category: authoring\n');
  put(entry, input);
  put('src/tests/skills/conventions-write/example.test.mjs', 'test');
  const { skills, conventions } = prepare();
  assert.deepEqual(conventions, fixtures.conventions);
  assert.deepEqual(Object.keys(skills), PRODUCT_SKILLS);
  for (const id of PRODUCT_SKILLS)
    assert.deepEqual(
      Object.keys(skills[id]).sort(),
      ['SKILL.md', 'references/example.md', ...support(id)].sort(),
    );
  const files = skills['conventions-write'];
  assert.equal(
    Buffer.from(files['references/example.md']).toString(),
    'Support content\n',
  );
  const { fields } = frontmatter(files['SKILL.md'].toString(), entry);
  assert.equal(fields.license, 'MIT');
  assert.deepEqual(
    { ...fields.metadata },
    {
      category: 'authoring',
      generatedBy: pkg.name,
      generatorVersion: pkg.version,
    },
  );
  assert.deepEqual(prepare().skills, skills);
  assert.equal(text(entry), input);
  assert.deepEqual(writes, []);
  for (const file of [
    'stray.test.mjs',
    'tests/nested/data.json',
    'tests/sample.test.mjs',
  ]) {
    const bad = sources();
    const path = 'src/templates/skills/conventions-write/scripts/' + file;
    bad.put(path, 'test');
    assert.throws(bad.prepare, {
      message: 'Unexpected test support: scripts/' + file,
    });
  }
});

test('bundling rejects tests and imports from other templates in production code', async () => {
  const { root, prepare } = sources();
  for (const [file, imports, reason] of [
    ['src/tests/data.mjs', [], /Test-only bundle input/],
    ['src/bad.mjs', [{ path: 'node:test' }], /Test-only bundle input/],
    [
      'src/templates/skills/conventions-optimize/scripts/validate.mjs',
      [],
      /Foreign template/,
    ],
  ]) {
    const inputs = {
      'src/cli/helpers/shared.mjs': { imports: [{ path: file }] },
      [file]: { imports },
    };
    await assert.rejects(
      packageAssets(root, prepare(), root, () => ({ metafile: { inputs } })),
      { message: reason },
    );
  }
});

test('assembly rejects absent, extra and linked convention sources', () => {
  for (const flags of [{ kind: 'link' }, { nlink: 2 }]) {
    const { put, prepare } = sources();
    put(template, '', flags);
    assert.throws(prepare, /Unsafe/);
  }
  const { put, prepare, nodes, root } = sources();
  nodes.delete(root + '/' + template);
  assert.throws(prepare, invalid);
  put(template, fixtures.conventions['conventions-cli.md']);
  put('src/templates/conventions/extra.md', 'unmanaged');
  assert.throws(prepare, invalid);
  const misplaced = sources();
  misplaced.put('src/templates/stray.md', 'unmanaged');
  assert.throws(misplaced.prepare, { ...invalid, path: 'stray.md' });
});

test('invalid template inventories, contents or identities block installation before writes', async () => {
  const expected = fixtures.conventions['conventions-cli.md'];
  const changed = Buffer.from(
    Buffer.from(expected).toString().replace('conventions-cli', 'other'),
  );
  for (const conventions of [
    undefined,
    {},
    { ...fixtures.conventions, 'extra.md': expected },
    { 'unexpected.md': expected },
    {
      ...fixtures.conventions,
      'conventions-cli.md': Buffer.from('# No metadata'),
    },
    { ...fixtures.conventions, 'conventions-cli.md': changed },
    { 'conventions-cli.md': expected },
  ]) {
    const state = memory();
    const response = await install(state, {
      ...productResources(),
      conventions,
    });
    assert.equal(response.exitCode, 3);
    assert.equal(response.result.diagnostics[0].code, 'PACKAGE_RESOURCE');
    assert.deepEqual(state.writes, []);
  }
});

test('reject incorrect skill identities, missing metadata and maintained stamps', () => {
  const { prepare, put } = sources();
  for (const content of [
    '# Skill',
    source().replace('conventions-write', 'wrong'),
    source().replace('Write useful project instructions.', '""'),
    source('license: Other\n'),
    source('metadata:\n  generatedBy: other-tool\n'),
    ...['"0.6.0"', 'PLACEHOLDER', '1'].map((value) =>
      source('metadata:\n  generatorVersion: ' + value + '\n'),
    ),
  ]) {
    put(entry, content);
    assert.throws(prepare);
  }
  put(entry, source());
  for (const invalid of [
    { name: '@example/other-tool' },
    { version: 'PLACEHOLDER' },
    { version: 0.4 },
  ])
    assert.throws(() => prepare({ ...pkg, ...invalid }), /Generator/);
});

test('reject links, aliases, incomplete trees and undeclared resources', () => {
  for (const flags of [{ kind: 'link' }, { nlink: 2 }]) {
    const { prepare, put } = sources();
    put(entry, source(), flags);
    assert.throws(prepare, /Unsafe/);
  }
  for (const path of [
    'notes/guide.md',
    'unowned.mjs',
    'conventions-build/references/EXAMPLE.md',
  ]) {
    const { prepare, put } = sources();
    put('src/templates/skills/' + path, 'Unexpected file');
    assert.throws(prepare, /declared product skill|alias/);
  }
  const { prepare, nodes, root } = sources();
  nodes.delete(root + '/src/templates/skills/conventions-build');
  assert.throws(prepare, /declared product skill/);
});

function productResources(prepare = sources().prepare) {
  const resources = prepare();
  for (const files of Object.values(resources.skills))
    files[NOTICES] = Buffer.from('MIT');
  return resources;
}

test('operational assets require complete nonempty support before installation', () => {
  const original = productResources();
  validateProductResources(original);
  const malformed = [
    undefined,
    Buffer.alloc(0),
    Buffer.from(' \n'),
    Buffer.from([0xff]),
  ];
  for (const id of PRODUCT_SKILLS)
    for (const path of DISTRIBUTED_SUPPORT[id])
      for (const content of malformed) {
        const resources = structuredClone(original);
        if (content === undefined) delete resources.skills[id][path];
        else resources.skills[id][path] = content;
        const expected = {
          ...invalid,
          path: '.agents/skills/' + id + '/' + path,
        };
        assert.throws(() => validateProductResources(resources), expected);
      }
});

test('derived assets validate inventory, identity, provenance and one release version', () => {
  const { skills, conventions } = productResources();
  const check = (skills) => validateProductResources({ skills, conventions });
  for (const incomplete of [
    { ...skills, extra: {} },
    { ...skills, 'conventions-build': undefined },
  ])
    assert.throws(() => check(incomplete), invalid);

  const files = skills['conventions-write'];
  const entry = files['SKILL.md'].toString();
  for (const [from, to] of [
    ['name: conventions-write', 'name: wrong'],
    ['license: MIT', 'license: Other'],
    ['generatedBy: "@devel-solid/conventions"', 'generatedBy: other'],
    ['generatorVersion: 0.6.0', 'generatorVersion: invalid'],
    ['generatorVersion: 0.6.0', 'generatorVersion: 0.7.0'],
  ]) {
    files['SKILL.md'] = Buffer.from(entry.replace(from, to));
    assert.throws(() => check(skills), invalid);
  }
});

test('source and generated trees resolve transitive example links before writes', () => {
  const { put, prepare, writes } = sources();
  const base = 'src/templates/skills/conventions-write/references/';
  put(
    base + 'writing-examples.md',
    '# Examples\n\n[Analysis](cases/analysis.md)\n',
  );
  put(
    base + 'cases/analysis.md',
    '# Analysis\n\n[Corrected](corrected/example.md)\n',
  );
  const missing = {
    code: 'PACKAGE_RESOURCE',
    path: /cases\/analysis.md$/,
    message: /corrected\/example.md/,
  };
  assert.throws(() => prepare(), missing);
  assert.equal(writes.length, 0);
  put(base + 'cases/corrected/example.md', '# Complete example\n');
  const resources = productResources(prepare);
  validateProductResources(resources);
  delete resources.skills['conventions-write'][
    'references/cases/corrected/example.md'
  ];
  assert.throws(() => validateProductResources(resources), missing);
});

function install({ root, io }, resources) {
  return execute('install', { repoRoot: root }, { io, resources });
}

test('install rejects missing transitive support before any project writes', async () => {
  const resources = productResources();
  resources.skills['conventions-write']['references/writing-examples.md'] =
    Buffer.from('# Examples\n\n[Missing](cases/corrected.md)\n');

  const existing = {
    'AGENTS.md': '# Existing instructions\r\n',
    'conventions/rules/testing/draft.md':
      '# Invalid authored draft preserved\n',
  };
  const state = memory({
    ...existing,
    '.agents/skills/conventions-build/SKILL.md':
      resources.skills['conventions-build']['SKILL.md'],
  });
  const response = await install(state, resources);
  assert.equal(response.exitCode, 3);
  assert.equal(response.result.diagnostics[0].code, 'PACKAGE_RESOURCE');
  assert.deepEqual(response.result.changes, []);
  assert.equal(state.writes.length, 0);
  for (const [path, bytes] of Object.entries(existing))
    assert.equal(state.text(path), bytes);
});

test('installation requires the refactoring filter and preserves existing convention review receipts', async () => {
  const resources = productResources();
  const path = 'conventions/rules/testing/test-focus.md';
  const authored = `---\r\ntrigger:\r\n  - Read when defining tests.\r\nreviewedHash: '${'a'.repeat(64)}'\r\n---\r\n# Test focus\r\n\r\nOne behavior per test.\r\n`;
  const legacyPath = 'conventions/rules/testing/legacy-focus.md';
  const legacy = authored
    .replace('trigger:\r\n  - ', 'trigger: ')
    .replace('# Test focus', '# Legacy focus');
  const state = memory({ [path]: authored, [legacyPath]: legacy });
  const response = await install(state, resources);
  assert.equal(response.exitCode, 0);
  assert.equal(state.text(path), authored);
  // Installation reports invalid inputs while preserving their original bytes.
  assert.equal(state.text(legacyPath), legacy);
  const filter = 'scripts/review-conventions.mjs';
  const installed = '.agents/skills/conventions-optimize/' + filter;
  assert.ok(
    response.result.changes.some((change) => change.path === installed),
  );
  delete resources.skills['conventions-optimize'][filter];
  const before = state.writes.length;
  const rejected = await install(state, resources);
  assert.equal(rejected.exitCode, 3);
  assert.equal(state.writes.length, before);
  assert.equal(state.text(path), authored);
  assert.equal(state.text(legacyPath), legacy);
});
