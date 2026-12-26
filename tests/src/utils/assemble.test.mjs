import {
  NOTICES,
  RUNTIME,
  getSkillSupport,
  getProductSkills,
} from '../../../src/utils/support.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBundles,
  prepareSkills,
  validateBundle,
} from '../../../src/utils/assemble.mjs';
import { frontmatter } from '../../../src/utils/index.mjs';
import { memory } from '../operations.mjs';

const pkg = { name: '@devel-solid/conventions', version: '0.6.0' };
const entry = 'src/skills/conventions-write/SKILL.md';
const invalid = { code: 'PACKAGE_RESOURCE', exitCode: 3 };
const support = (id) =>
  getSkillSupport()[id].filter((file) => file !== NOTICES);
const source = (extra = '') =>
  `---\nname: conventions-write\ndescription: Write useful project instructions.\n${extra}---\nBody\n`;

function sources(misplacedSkill) {
  const state = memory();
  const { root, io, put } = state;
  for (const id of getProductSkills()) {
    const path = (id === misplacedSkill ? 'src/other/' : 'src/skills/') + id;
    put(path + '/SKILL.md', source().replace('conventions-write', id));
    put(path + '/references/example.md', 'Support content\n');
    for (const file of support(id)) put(path + '/' + file, 'Support\n');
  }
  return {
    ...state,
    prepare: (metadata = pkg) => prepareSkills(root, metadata, io),
  };
}

test('assembly includes all declared trees and stamps derived metadata without editing sources', () => {
  const { prepare, put, text, writes } = sources();
  const input = source('license: MIT\nmetadata:\n  category: authoring\n');
  put(entry, input);
  put('src/other.mjs', 'Unrelated module');
  put('tooling/repository/check.mjs', 'Maintenance code');
  put('src/utils/support.mjs', 'Utility code');
  put('tests/src/skills/conventions-write/example.test.mjs', 'test');
  const skills = prepare();
  assert.deepEqual(Object.keys(skills).sort(), [
    'conventions-optimize',
    'conventions-write',
  ]);
  for (const id of getProductSkills())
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
  assert.deepEqual(prepare(), skills);
  assert.equal(text(entry), input);
  assert.deepEqual(writes, []);
  for (const file of [
    'stray.test.mjs',
    'tests/nested/data.json',
    'tests/sample.test.mjs',
  ]) {
    const bad = sources();
    const path = 'src/skills/conventions-write/scripts/' + file;
    bad.put(path, 'test');
    assert.throws(bad.prepare, {
      path,
      message: 'Unexpected test support: scripts/' + file,
    });
  }
});

test('bundling rejects direct and transitive inputs from tests and other skills', async () => {
  const { root, prepare } = sources();
  const [caller, other] = getProductSkills();
  const runtime = `src/skills/${caller}/${RUNTIME}`;
  const shared = 'src/utils/shared.mjs';
  for (const [file, imports, reason] of [
    [`tests/src/skills/${caller}/data.mjs`, [], 'Test-only bundle input'],
    ['tooling/index.mjs', [], 'Checkout-only bundle input'],
    ['../local.mjs', [], 'Checkout-only bundle input'],
    ['src/fixtures/data.mjs', [], 'Test-only bundle input'],
    ['src/bad.mjs', [{ path: 'node:test' }], 'Test-only bundle input'],
    [
      'src/bad.mjs',
      [{ path: 'node:test/reporters' }],
      'Test-only bundle input',
    ],
    [`src/skills/${other}/${RUNTIME}`, [], 'Foreign template in ' + runtime],
  ]) {
    for (const first of [file, shared]) {
      const inputs = {
        [runtime]: { imports: [{ path: first }] },
        [file]: { imports },
      };
      if (first === shared) inputs[shared] = { imports: [{ path: file }] };
      await assert.rejects(
        buildBundles(root, prepare(), ({ entryPoints }) => {
          assert.deepEqual(entryPoints, [root + '/' + runtime]);
          return { metafile: { inputs, outputs: {} } };
        }),
        { message: reason + ': ' + file },
      );
    }
  }
});

test('skill runtimes and entry points accept built-ins and reject external packages and test outputs', async () => {
  const { root, prepare } = sources();
  for (const [external, error] of [
    ['@devel-solid/conventions-utils', /Unbundled dependency/],
    ['node:test/reporters', /Test-only dependency/],
  ]) {
    for (const targetRuntime of [true, false]) {
      let calls = 0;
      await assert.rejects(
        buildBundles(root, prepare(), ({ entryPoints: [entry] }) => {
          calls++;
          const path =
            entry.endsWith(RUNTIME) === targetRuntime ? external : 'node:fs';
          return {
            outputFiles: [
              { contents: Buffer.from('export const example = 1;') },
            ],
            metafile: {
              inputs: {},
              outputs: { 'out.js': { imports: [{ path }] } },
            },
          };
        }),
        error,
      );
      assert.equal(calls, targetRuntime ? 1 : 2);
    }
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

test('discovery requires exactly the declared directories under src/skills', () => {
  assert.throws(
    sources('conventions-optimize').prepare,
    /src\/skills\/conventions-optimize/,
  );
  for (const file of [
    'index.mjs',
    'check.mjs',
    'utils/module.mjs',
    'other/SKILL.md',
  ]) {
    const { prepare, put } = sources();
    put('src/skills/' + file, 'Unexpected file');
    assert.throws(prepare, {
      message:
        'Expected exactly the declared product skill directories. Check src/skills/' +
        file.split('/')[0],
    });
  }
  const { prepare, put } = sources();
  put('src/skills/conventions-optimize', 'File in place of a directory');
  assert.throws(prepare, {
    code: 'PATH_TYPE',
    path: 'src/skills/conventions-optimize',
  });
});

test('discovery identifies unsafe paths and missing support in the source tree', () => {
  for (const flags of [{ kind: 'link' }, { nlink: 2 }]) {
    const { prepare, put } = sources();
    put(entry, source(), flags);
    assert.throws(prepare, { code: 'PATH_UNSAFE', path: entry });
  }
  const alias = sources();
  const duplicate = 'src/skills/conventions-optimize/references/EXAMPLE.md';
  alias.put(duplicate, 'Unexpected file');
  assert.throws(alias.prepare, { code: 'PATH_ALIAS', path: duplicate });
  for (const id of getProductSkills()) {
    for (const script of ['validate', 'sync']) {
      const { prepare, nodes, root } = sources();
      const path = `src/skills/${id}/scripts/${script}.mjs`;
      assert.ok(nodes.delete(root + '/' + path));
      assert.throws(prepare, { ...invalid, path });
    }
  }
});

function bundledSkills(prepare = sources().prepare) {
  const resources = prepare();
  for (const files of Object.values(resources))
    files[NOTICES] = Buffer.from('MIT');
  return resources;
}

test('operational assets require complete nonempty support before installation', () => {
  const original = bundledSkills();
  validateBundle(original);
  const malformed = [
    undefined,
    Buffer.alloc(0),
    Buffer.from(' \n'),
    Buffer.from([0xff]),
  ];
  for (const [id, paths] of Object.entries(getSkillSupport()))
    for (const path of paths)
      for (const content of malformed) {
        const resources = structuredClone(original);
        if (content === undefined) delete resources[id][path];
        else resources[id][path] = content;
        const expected = {
          ...invalid,
          path: '.agents/skills/' + id + '/' + path,
        };
        assert.throws(() => validateBundle(resources), expected);
      }
});

test('derived assets validate inventory, identity, provenance and one release version', () => {
  const skills = bundledSkills();
  for (const incomplete of [
    { ...skills, 'extra-skill': {} },
    { ...skills, 'conventions-optimize': undefined },
  ])
    assert.throws(() => validateBundle(incomplete), invalid);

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
    assert.throws(() => validateBundle(skills), invalid);
  }
});

test('source and generated trees resolve transitive example links before writes', () => {
  const { put, prepare, writes } = sources();
  const base = 'src/skills/conventions-write/references/';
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
  const resources = bundledSkills(prepare);
  validateBundle(resources);
  delete resources['conventions-write'][
    'references/cases/corrected/example.md'
  ];
  assert.throws(() => validateBundle(resources), missing);
});

test('moving linked support requires changes only inside the skill', () => {
  const { put, prepare } = sources();
  const moved = 'references/additional/example.md';
  put(entry, source() + '[Example](' + moved + ')\n');
  assert.throws(prepare, /additional\/example.md/);
  put('src/skills/conventions-write/' + moved, 'New location\n');
  const result = bundledSkills(prepare);
  validateBundle(result);
  assert.equal(
    Buffer.from(result['conventions-write'][moved]).toString(),
    'New location\n',
  );
});

test('assembly rejects skill links to other product skills', () => {
  const { put, prepare } = sources();
  put(entry, source() + '[Foreign](../conventions-optimize/SKILL.md)\n');
  assert.throws(prepare, invalid);
});
