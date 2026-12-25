import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from '@devel-solid/conventions-utils/testing';
import {
  run,
  blocked,
  assertFiles,
  convention,
  createResources,
  skill,
  bytes,
  defaultRules,
  createDefaults,
  codes,
} from '../utils/operations.mjs';
import { compose } from '../../src/utils/inventory.mjs';
import { install } from '../../src/commands/install.mjs';

const optimize = '.agents/skills/conventions-optimize';

async function refresh(fs, protectedFiles = {}) {
  const { changes } = await run(fs, 'install', { dryRun: true });
  const actual = await run(fs, 'install');
  assert.deepEqual(
    actual.changes.map((c) => ({ ...c, status: 'pending' })),
    changes,
  );
  assert.deepEqual((await run(fs, 'install')).changes, []);
  assertFiles(fs, protectedFiles);
  return changes;
}

test('setup, refresh and repair preserve the client development dependency and lockfile', async () => {
  const files = {
    'package.json': JSON.stringify({
      devDependencies: { '@devel-solid/conventions': '2.1.0' },
    }),
    'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
  };
  const fs = memory(files);
  await refresh(fs, files);
  fs.io.unlink(join(fs.root, defaultRules().path));
  await run(fs, 'doctor', { fix: true });
  assertFiles(fs, files);
  for (const file of Object.keys(files))
    assert.ok(!fs.writes.some(([, path]) => path === join(fs.root, file)));
});

test('first install previews both defaults and exposes their triggers without a second sync', async () => {
  const { path, template, usage, usageTemplate } = defaultRules();
  const fs = memory();
  const plan = await run(fs, 'install', { dryRun: true });
  assert.deepEqual(plan.health, { exitCode: 0, projected: true });
  assert.deepEqual(plan.diagnostics, []);
  const paths = plan.changes.map((c) => c.path);
  assert.deepEqual(paths.slice(0, 3), ['conventions/rules', path, usage]);
  assert.equal(paths.at(-1), 'AGENTS.md');
  const applied = await run(fs, 'install');
  assert.deepEqual(
    applied.changes.map((c) => c.path),
    paths,
  );
  assert.deepEqual(applied.health, { exitCode: 0, projected: false });
  assert.deepEqual(fs.io.names(join(fs.root, '.agents/skills')).sort(), [
    'conventions-optimize',
    'conventions-write',
  ]);
  assertFiles(fs, { [path]: template, [usage]: usageTemplate });
  const index = fs.text('AGENTS.md');
  assert.ok(
    index.includes(
      `### Conventions CLI\n\nFile: \`${path}\`\n\n- Read before updating skills.`,
    ),
  );
  assert.ok(
    index.includes(
      `### Conventions usage\n\nFile: \`${usage}\`\n\n- Read before editing conventions.`,
    ),
  );
  assert.deepEqual(fs.io.names(join(fs.root, 'conventions')), ['rules']);
  assert.deepEqual(fs.io.names(join(fs.root, 'conventions/rules')), [
    'conventions',
  ]);
  assert.deepEqual((await run(fs, 'doctor')).diagnostics, []);
  assert.deepEqual((await run(fs, 'install')).changes, []);
});

test('first install preserves handwritten or foreign instructions while installing both defaults', async () => {
  const { path, template, usage, usageTemplate } = defaultRules();
  for (const source of ['# Handwritten', '---\ngeneratedBy: foreign\n---\n']) {
    const fs = memory({ 'AGENTS.md': source });
    assert.deepEqual(codes(await run(fs, 'install')), ['DOCUMENT_CONFLICT']);
    assertFiles(fs, {
      'AGENTS.md': source,
      [path]: template,
      [usage]: usageTemplate,
    });
  }
});

test('a stamped skill outside the inventory cannot establish ownership', async () => {
  const files = {
    '.agents/skills/custom/SKILL.md': skill(
      'custom',
      'metadata:\n  generatedBy: "@devel-solid/conventions"\n  generatorVersion: "1.0.0"\n',
    ),
    '.agents/skills/custom/notes.md': 'Local notes',
    'skills-lock.json': '{"skills":{"custom":{}}}',
  };
  const fs = memory(files);
  const skillsRoot = join(fs.root, '.agents/skills') + '/';
  const active = Object.keys(createResources().skills);
  const { info, read } = fs.io;
  fs.io.info = (path) => {
    if (path.startsWith(skillsRoot))
      assert.ok(
        active.includes(path.slice(skillsRoot.length).split('/')[0]),
        path,
      );
    return info(path);
  };
  fs.io.read = (path) => {
    assert.ok(!path.startsWith(skillsRoot + 'custom/'));
    return read(path);
  };
  const changes = await refresh(fs);
  assert.ok(changes.every((c) => !c.path.startsWith('.agents/skills/custom/')));
  assert.deepEqual(codes(await run(fs, 'doctor')), []);
  fs.io.read = read;
  const { path, template, usage, usageTemplate } = defaultRules();
  assertFiles(fs, { ...files, [path]: template, [usage]: usageTemplate });

  const partial = memory({ ...files, [optimize + '/note']: 'Unproven' });
  for (const mode of [{ dryRun: true }, {}])
    await blocked(partial, 'install', 'SKILL_CONFLICT', mode);
});

test('unsafe support and aliases block installation before writes', async () => {
  const entry = createResources().skills['conventions-optimize']['SKILL.md'];
  for (const [path, node, code] of [
    [optimize, { kind: 'link' }, 'PATH_UNSAFE'],
    [optimize + '/scripts/link', { kind: 'link' }, 'PATH_UNSAFE'],
    [optimize + '/scripts/shared', { nlink: 2 }, 'PATH_UNSAFE'],
    [optimize + '/scripts/special', { kind: 'other' }, 'PATH_UNSAFE'],
    [optimize + '/skill.md', {}, 'PATH_ALIAS'],
    [optimize + '/scripts/NOTE', {}, 'PATH_ALIAS'],
  ]) {
    const fs = memory({
      [optimize + '/SKILL.md']: entry,
      [optimize + '/scripts/note']: 'extra',
    });
    fs.put(path, 'unsafe', node);
    for (const mode of [{ dryRun: true }, {}])
      await blocked(fs, 'install', code, mode);
  }
});

test('failure before the first skill entrypoint permits retry without overwriting the new agreement', async () => {
  const { path } = defaultRules();
  const fs = memory();
  const rename = fs.io.rename;
  fs.io.rename = (from, to) => {
    if (to.endsWith('/SKILL.md')) throw new Error('interrupted');
    rename(from, to);
  };
  const failed = await run(fs, 'install', {}, 3);
  assert.equal(failed.changes.find((c) => c.path === path).status, 'completed');
  assert.equal(failed.changes.at(-1).status, 'pending');
  const edited = fs.text(path) + '\nA local edit.\n';
  fs.put(path, edited);
  fs.io.rename = rename;
  await run(fs, 'install');
  assert.equal(fs.text(path), edited);
  assert.deepEqual(codes(await run(fs, 'doctor')), []);
});

test('install removes surplus files and empty directories only inside managed skills', async () => {
  const fs = memory();
  const changes = await refresh(fs);
  assert.ok(
    changes.some(
      (c) => c.path === 'conventions/rules' && c.action === 'create',
    ),
  );
  const authored = {
    'conventions/rules/testing/custom.md': '# Draft without metadata.',
    '.agents/skills/unrelated/SKILL.md': '# Authored draft.',
    '.agents/skills/unrelated/scripts/tests/own.test.mjs': 'local',
    'src/local/SKILL.md': 'source',
    'tests/local/validate.test.mjs': 'test',
    'AGENTS.md': '# Handwritten instructions.',
    '.git/HEAD': 'ref: refs/heads/main\n',
  };
  for (const [path, source] of Object.entries(authored)) fs.put(path, source);
  const surplus = [
    'write/unwanted.txt',
    'write/scripts/extra.mjs',
    'write/references/extra/example.md',
    'optimize/scripts/extra/item.mjs',
  ].map((p) => '.agents/skills/conventions-' + p);
  for (const path of surplus) fs.put(path, 'extra');
  const empty = join(
    fs.root,
    '.agents/skills/conventions-write/references/extra/empty',
  );
  fs.io.mkdir(empty);
  const { names } = fs.io;
  let visits = 0;
  fs.io.names = (path) => {
    if (path === empty) visits++;
    return names(path);
  };
  await run(fs, 'install', { dryRun: true });
  assert.equal(visits, 1);
  fs.io.names = names;
  const removed = await refresh(fs, authored);
  assert.ok(!fs.nodes.has(empty));
  for (const path of surplus) {
    assert.ok(
      removed.some((c) => c.path === path && c.action === 'delete'),
      path,
    );
    assert.equal(fs.nodes.has(join(fs.root, path)), false);
  }
});

test('regular files cannot occupy packaged skill directories', async () => {
  const resources = createResources();
  for (const id of Object.keys(resources.skills)) {
    const path = `.agents/skills/${id}`;
    const fs = memory({ [path]: 'Protected authored file.\n' });

    for (const mode of [{ dryRun: true }, {}]) {
      await blocked(fs, 'install', 'PATH_TYPE', mode);
      assert.equal(fs.text(path), 'Protected authored file.\n');
    }
  }
});

test('install replaces proven managed file and directory topologies without adopting unrelated paths', async () => {
  const fs = memory();
  await run(fs, 'install');
  const id = 'conventions-write',
    base = `.agents/skills/${id}`;
  fs.put(`${base}/support/item.mjs`, 'obsolete support');

  for (const [path, text] of [
    ['support', 'one regular file'],
    ['support/item.mjs', 'nested again'],
  ]) {
    const skills = createResources().skills;
    skills[id][path] = bytes(text);
    await run(fs, 'install', {}, 0, compose('2.1.0', skills, createDefaults()));
    assert.equal(fs.text(base + '/' + path), text);
  }
  fs.put('.agents/skills/unrelated/support', 'authored');
  await run(fs, 'install');
  assert.equal(fs.text('.agents/skills/unrelated/support'), 'authored');
});

test('installation repairs missing skill resources and ensures the convention directory', async () => {
  const resources = createResources();
  const [id] = Object.keys(resources.skills);
  const base = `.agents/skills/${id}`;
  const state = memory({
    [`${base}/SKILL.md`]: resources.skills[id]['SKILL.md'],
    'AGENTS.md': '# Authored root',
  });

  const changes = await refresh(state);
  assert.ok(changes.some((c) => c.path.endsWith('scripts/sync.mjs')));
  assert.equal(state.text('AGENTS.md'), '# Authored root');
  await run(state, 'install');
  assert.equal(
    state.io.info(join(state.root, 'conventions/rules')).kind,
    'directory',
  );
});

test('recognized installation can recover a sibling without an entry, but ambiguous entries remain protected', async () => {
  const resources = createResources();
  const [id, other] = Object.keys(resources.skills);
  const base = `.agents/skills/${id}`;
  const sibling = `.agents/skills/${other}`;
  const fs = memory({
    [`${base}/SKILL.md`]: resources.skills[id]['SKILL.md'],
    [`${sibling}/obsolete.mjs`]: 'partial support',
  });
  await run(fs, 'install');
  assert.equal(fs.nodes.has(join(fs.root, `${sibling}/obsolete.mjs`)), false);
  for (const entry of [
    '# Authored local procedure',
    '---\nname: other\nmetadata: {generatedBy: "@devel-solid/conventions", generatorVersion: "0.6.0"}\n---\n',
    `---\nname: ${other}\nmetadata: {generatedBy: "@devel-solid/conventions", generatorVersion: invalid}\n---\n`,
  ]) {
    const fs = memory({
      [`${base}/SKILL.md`]: resources.skills[id]['SKILL.md'],
      [`${sibling}/SKILL.md`]: entry,
    });

    await blocked(fs, 'install', 'SKILL_CONFLICT');
    assert.equal(fs.text(sibling + '/SKILL.md'), entry);
  }
  await blocked(
    memory({ [base + '/notes.txt']: 'unproven content' }),
    'install',
    'SKILL_CONFLICT',
  );
});

async function restoreOptimize(fs, authored) {
  const resources = createResources();
  const changes = await refresh(fs, authored);
  assert.ok(changes.some((c) => c.path === optimize + '/SKILL.md'));
  for (const [path, value] of Object.entries(
    resources.skills['conventions-optimize'],
  ))
    assert.deepEqual(fs.io.read(join(fs.root, optimize, path)), value);
  return changes;
}

test('install restores a missing refactoring skill without changing authored inputs', async () => {
  const resources = createResources();
  const authored = convention(
    'Fixture independence',
    'Read when changing fixtures.',
  );
  const files = {
    'conventions/rules/testing/fixture-independence.md': authored,
    'AGENTS.md': '# Handwritten instructions\r\nKeep this exact content.\r\n',
    '.agents/skills/custom/SKILL.md': '# Unrelated authored skill',
  };
  const fs = memory(files);
  for (const [path, content] of Object.entries(
    resources.skills['conventions-write'],
  ))
    fs.put(`.agents/skills/conventions-write/${path}`, content);

  const changes = await restoreOptimize(fs, files);
  assert.ok(
    changes.some(
      (c) => c.path === optimize + '/references/refactoring-examples.md',
    ),
  );
  assert.ok(changes.every((c) => c.path.startsWith(optimize + '/')));
});

test('a foreign refactoring entrypoint blocks installation before any writes', async () => {
  const resources = createResources();
  const path = '.agents/skills/conventions-optimize/SKILL.md';
  const fs = memory({
    '.agents/skills/conventions-write/SKILL.md':
      resources.skills['conventions-write']['SKILL.md'],
    [path]: '# Locally authored refactoring procedure',
  });

  for (const mode of [{ dryRun: true }, {}])
    await blocked(fs, 'install', 'SKILL_CONFLICT', mode);
  assert.equal(fs.text(path), '# Locally authored refactoring procedure');
});

test('install adopts empty targets, diagnoses invalid authored content and preserves its bytes', async () => {
  const resources = createResources();
  const fs = memory();
  const [id] = Object.keys(resources.skills);
  const base = `.agents/skills/${id}`;
  fs.put(`${base}/placeholder`, '');
  fs.nodes.delete(join(fs.root, `${base}/placeholder`));
  await run(fs, 'install');
  fs.put('conventions/rules/testing/draft.md', new Uint8Array([255]));
  fs.put('AGENTS.md', new Uint8Array([255]));
  fs.put('.agents/skills/local/SKILL.md', '# Draft');
  const read = fs.io.read;
  fs.io.read = (path) => {
    assert.ok(!path.startsWith(join(fs.root, '.agents/skills/local')));
    return read(path);
  };
  for (const options of [{ dryRun: true }, {}]) {
    const result = await run(fs, 'install', options);
    assert.equal(result.health.exitCode, 2);
    assert.deepEqual(
      result.diagnostics.map((d) => d.code),
      ['SOURCE_UTF8', 'DOCUMENT_CONFLICT'],
    );
    assert.deepEqual(result.changes, []);
    assertFiles(fs, {
      'conventions/rules/testing/draft.md': new Uint8Array([255]),
      'AGENTS.md': new Uint8Array([255]),
    });
  }
});

test('install validates complete package resources before any directory or file writes', async () => {
  const resources = createResources();
  for (const id of Object.keys(resources.skills)) {
    for (const file of [
      null,
      ...Object.keys(resources.skills[id]).filter(
        (p) => p !== 'references/note.md',
      ),
    ]) {
      const fs = memory();
      const data = createResources();
      if (!file) delete data.skills[id];
      else if (file === 'SKILL.md') data.skills[id][file] = skill(id);
      else if (file === 'scripts/lib/index.mjs')
        data.skills[id][file] = bytes('');
      else delete data.skills[id][file];
      await run(fs, 'install', {}, 3, data);
      assert.equal(fs.writes.length, 0);
    }
  }
});

test('public installation rejects unsafe skill targets before creating conventions or writing resources', async () => {
  const resources = createResources();
  const [id] = Object.keys(resources.skills);
  for (const override of [{ kind: 'link' }, { nlink: 2 }, { kind: 'other' }]) {
    const fs = memory();
    fs.put(
      `.agents/skills/${id}/SKILL.md`,
      resources.skills[id]['SKILL.md'],
      override,
    );
    await blocked(fs, 'install', 'PATH_UNSAFE');
    assert.equal(fs.nodes.has(join(fs.root, 'conventions/rules')), false);
  }
});

test('partial file failure report completed/pending effects and retry converges', async () => {
  const path = 'conventions/rules/testing/testing.md';
  const authored = bytes(convention().replaceAll('\n', '\r\n'));
  const fs = memory({ [path]: authored }),
    original = fs.io.rename;
  let count = 0;
  fs.io.rename = (...args) => {
    if (++count === 3) throw new Error('unit failure');
    original(...args);
  };
  const failed = await run(fs, 'install', {}, 3);
  assert.ok(failed.changes.some((c) => c.status === 'completed'));
  assert.ok(failed.changes.some((c) => c.status === 'pending'));
  assert.deepEqual(fs.io.read(join(fs.root, path)), authored);
  fs.io.rename = original;
  await run(fs, 'install');
  assert.equal((await run(fs, 'install')).changes.length, 0);
  assert.deepEqual(fs.io.read(join(fs.root, path)), authored);
});
const packageManifest = JSON.stringify({
  name: '@devel-solid/conventions',
  bin: { conventions: 'dist/cli.js' },
});

test('install preserves the source package, private skills and authored convention bytes', async () => {
  const path = 'conventions/rules/team/regras-gerais.md';
  const files = {
    'package.json': packageManifest,
    [path]: bytes(
      '\ufeff---\r\ntrigger:\r\n  - "Leia ao revisar."\r\n---\r\n\r\n# Regras gerais\r\n\r\n日本語の本文。  \r\n\r\n',
    ),
    '.agents/skills/conventions-publish/SKILL.md': skill('conventions-publish'),
    '.agents/skills/.tool-target': bytes('codex\n'),
    '.agents/skills/tool-metadata.bin': new Uint8Array([0, 255, 13, 10]),
    '.agents/skills/conventions-write/SKILL.md':
      createResources().skills['conventions-write']['SKILL.md'],
  };
  const fs = memory(files);
  const changes = await refresh(fs, files);
  assert.ok(changes.some(({ path }) => path.endsWith('/SKILL.md')));
  assert.ok(
    fs.writes.every(
      ([, p]) => !p.startsWith(join(fs.root, 'conventions/rules')),
    ),
  );
  assert.match(
    fs.text('AGENTS.md'),
    /### Regras gerais[\s\S]*- Leia ao revisar\./,
  );
});

test('install and repair reject installed package targets before writing', async () => {
  for (const location of [
    'node_modules/@devel-solid/conventions',
    'node_modules/conventions',
  ]) {
    const fs = memory({ [`${location}/package.json`]: packageManifest });
    fs.put(`${location}/nested/project.txt`, 'Preserved');
    for (const target of [location, `${location}/nested`]) {
      const repoRoot = join(fs.root, target);
      await blocked(fs, 'install', 'PACKAGE_TARGET', { repoRoot });
      await blocked(fs, 'doctor', 'PACKAGE_TARGET', { repoRoot, fix: true });
    }
    assert.deepEqual(fs.writes, []);
    assert.equal(fs.text(`${location}/nested/project.txt`), 'Preserved');
  }
});

test('invalid template inventories, contents or identities block installation before writes', async () => {
  const fixtures = createResources();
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
    const response = install(
      { repoRoot: state.root },
      {
        io: state.io,
        resources: {
          ...createResources(),
          conventions,
        },
      },
    );
    assert.equal(response.exitCode, 3);
    assert.equal(response.result.diagnostics[0].code, 'PACKAGE_RESOURCE');
    assert.deepEqual(state.writes, []);
  }
});

test('install rejects missing transitive support before any project writes', async () => {
  const resources = createResources();
  resources.skills['conventions-write']['references/writing-examples.md'] =
    Buffer.from('# Examples\n\n[Missing](cases/corrected.md)\n');

  const existing = {
    'AGENTS.md': '# Existing instructions\r\n',
    'conventions/rules/testing/draft.md':
      '# Invalid authored draft preserved\n',
  };
  const state = memory({
    ...existing,
    '.agents/skills/conventions-write/SKILL.md':
      resources.skills['conventions-write']['SKILL.md'],
  });
  const response = install(
    { repoRoot: state.root },
    { io: state.io, resources },
  );
  assert.equal(response.exitCode, 3);
  assert.equal(response.result.diagnostics[0].code, 'PACKAGE_RESOURCE');
  assert.deepEqual(response.result.changes, []);
  assert.equal(state.writes.length, 0);
  for (const [path, bytes] of Object.entries(existing))
    assert.equal(state.text(path), bytes);
});

test('installation requires the refactoring filter and preserves existing convention review receipts', async () => {
  const resources = createResources();
  const path = 'conventions/rules/testing/test-focus.md';
  const authored = `---\r\ntrigger:\r\n  - Read when defining tests.\r\nreviewedHash: '${'a'.repeat(64)}'\r\n---\r\n# Test focus\r\n\r\nOne behavior per test.\r\n`;
  const invalidPath = 'conventions/rules/testing/invalid-focus.md';
  const invalid = authored
    .replace('trigger:\r\n  - ', 'trigger: ')
    .replace('# Test focus', '# Invalid focus');
  const state = memory({ [path]: authored, [invalidPath]: invalid });
  const response = install(
    { repoRoot: state.root },
    { io: state.io, resources },
  );
  assert.equal(response.exitCode, 0);
  assert.equal(state.text(path), authored);
  assert.deepEqual(codes(response.result), ['SOURCE_TRIGGER']);
  assert.equal(response.result.diagnostics[0].path, invalidPath);
  assert.equal(state.text(invalidPath), invalid);
  const filter = 'scripts/review-conventions.mjs';
  const installed = '.agents/skills/conventions-optimize/' + filter;
  assert.ok(
    response.result.changes.some((change) => change.path === installed),
  );
  delete resources.skills['conventions-optimize'][filter];
  const before = state.writes.length;
  const rejected = install(
    { repoRoot: state.root },
    { io: state.io, resources },
  );
  assert.equal(rejected.exitCode, 3);
  assert.equal(state.writes.length, before);
  assert.equal(state.text(path), authored);
  assert.equal(state.text(invalidPath), invalid);
});

test('unrelated authored files are never read or changed', async () => {
  const files = {
    'project.yml': 'invalid: [yaml\n',
    'notes/testing.md': '# Authored text outside convention discovery.\n',
    'docs/testing.md': '# Unrelated instructions.\n',
  };
  const fs = memory({
    ...files,
    'conventions/rules/testing/testing.md': convention(),
  });
  const originalRead = fs.io.read;
  fs.io.read = (path) => {
    for (const file of Object.keys(files))
      assert.notEqual(path, join(fs.root, file));
    return originalRead(path);
  };
  for (const options of [{ dryRun: true }, {}]) {
    const { changes } = await run(fs, 'install', options);
    assert.ok(changes.every(({ path }) => !Object.hasOwn(files, path)));
  }
  fs.io.read = originalRead;
  assertFiles(fs, files);
  assert.match(fs.text('AGENTS.md'), /Testing/);
});

test('install leaves foreign skills opaque, even when rejecting references to them', async () => {
  const base = '.agents/skills/third-party';
  const fs = memory({
    [base + '/SKILL.md']: '---\nunknown: true\n---\n',
    [base + '/private']: 'unreadable',
    'conventions/rules/testing/testing.md': convention(),
  });
  const accesses = [];
  for (const method of ['info', 'names', 'read']) {
    const original = fs.io[method];
    fs.io[method] = (path) => {
      if (path.startsWith(join(fs.root, base))) {
        accesses.push(path);
        throw new Error('foreign access');
      }
      return original(path);
    };
  }

  await refresh(fs);
  fs.put(
    'conventions/rules/testing/testing.md',
    convention() + '[private](../../../.agents/skills/third-party/private)',
  );
  assert.deepEqual(codes(await run(fs, 'install')), ['RESOURCE_LINK']);
  assert.deepEqual(accesses, []);
  assert.ok(
    fs.writes.every(([, path]) => !path.startsWith(join(fs.root, base))),
  );
});
