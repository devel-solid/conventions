import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from '../helpers/memory.mjs';
import {
  run,
  blocked,
  preview,
  assertFiles,
  convention,
  resources,
  skill,
  bytes,
  defaultRules,
  codes,
} from '../helpers/operations.mjs';
import { PRODUCT_SKILLS } from '../../../cli/helpers/product.mjs';
import { readPackageResources } from '../../../cli/commands/install.mjs';
import { execute } from '../../../cli/helpers/runtime.mjs';

const { path, template, usage, usageTemplate } = defaultRules;
const optimize = '.agents/skills/conventions-optimize';

async function refresh(fs, protectedFiles = {}) {
  const { changes } = await run(fs, 'install', preview);
  const actual = await run(fs, 'install');
  assert.deepEqual(
    actual.changes.map((c) => ({ ...c, status: 'pending' })),
    changes,
  );
  assert.deepEqual((await run(fs, 'install')).changes, []);
  assertFiles(fs, protectedFiles);
  return changes;
}

test('first install previews both defaults and exposes their triggers without a second sync', async () => {
  const fs = memory();
  const plan = await run(fs, 'install', preview);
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

test('failure before the first skill entrypoint permits retry without overwriting the new agreement', async () => {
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

function bundledSkills(nlink = 1) {
  const source = memory();
  for (const [file, content] of Object.entries(resources.conventions))
    source.put('conventions/' + file, content, { nlink });
  for (const [id, files] of Object.entries(resources.skills))
    for (const [path, content] of Object.entries(files))
      source.put(`skills/${id}/${path}`, content, { nlink });
  return source;
}

function installFrom(source, project, dryRun) {
  return execute(
    'install',
    { repoRoot: project.root, dryRun },
    {
      io: project.io,
      get resources() {
        return readPackageResources(source.io, source.root);
      },
    },
  );
}

test('bundled assets produce identical previews for copies and hard links', async () => {
  const copies = bundledSkills();
  const linked = bundledSkills(2);
  const project = memory();
  assert.deepEqual(readPackageResources(linked.io, linked.root), resources);
  const preview = await installFrom(copies, project, true);
  assert.equal(preview.exitCode, 0);
  assert.ok(preview.result.changes.length);
  assert.deepEqual(await installFrom(linked, project, true), preview);
  assert.deepEqual(project.writes, []);
  assert.deepEqual(copies.writes, []);
  assert.deepEqual(linked.writes, []);
});

test('hard-linked package files install independently and only once', async () => {
  const source = bundledSkills(2);
  const project = memory();
  const installed = await installFrom(source, project, false);
  assert.equal(installed.exitCode, 0);
  for (const [file, content] of Object.entries(resources.conventions)) {
    const target = join(project.root, 'conventions/rules/conventions', file);
    assert.deepEqual(project.io.read(target), content);
    assert.equal(project.io.info(target).nlink, 1);
  }
  for (const [id, files] of Object.entries(resources.skills))
    for (const [path, content] of Object.entries(files)) {
      const target = join(project.root, '.agents/skills', id, path);
      assert.deepEqual(project.io.read(target), content);
      assert.equal(project.io.info(target).nlink, 1);
    }
  project.writes.length = 0;
  const repeat = await installFrom(source, project, false);
  assert.equal(repeat.exitCode, 0);
  assert.deepEqual(repeat.result.changes, []);
  assert.deepEqual(project.writes, []);
  assert.deepEqual(source.writes, []);
  assert.deepEqual(readPackageResources(source.io, source.root), resources);
});

async function assertInstallBlocked(source, project, code, path) {
  for (const dryRun of [true, false]) {
    const { result, exitCode } = await installFrom(source, project, dryRun);
    assert.equal(exitCode, code === 'PACKAGE_RESOURCE' ? 3 : 2);
    assert.equal(result.diagnostics[0].code, code);
    assert.equal(result.diagnostics[0].path, path);
    assert.deepEqual(result.changes, []);
    assert.deepEqual(project.writes, []);
    assert.deepEqual(source.writes, []);
  }
}

test('bundled assets reject unsafe ancestors, links and special files', async () => {
  for (const [path, kind] of [
    ['skills', 'link'],
    ['conventions/conventions-cli.md', 'link'],
    ['conventions/conventions-cli.md', 'other'],
    ['skills/conventions-build/scripts/lib', 'link'],
    ['skills/conventions-write/SKILL.md', 'link'],
    ['skills/conventions-write/SKILL.md', 'other'],
  ]) {
    const source = bundledSkills(2);
    source.put(path, '', { kind });
    await assertInstallBlocked(source, memory(), 'PATH_UNSAFE', path);
  }
});

test('bundled skills reject portable aliases and incomplete support', async () => {
  const source = bundledSkills(2);
  const alias = 'skills/conventions-write/skill.md';
  source.put(alias, 'alias');
  await assertInstallBlocked(
    source,
    memory(),
    'PATH_ALIAS',
    'skills/conventions-write/SKILL.md',
  );

  const incomplete = bundledSkills(2);
  const missing = 'skills/conventions-build/scripts/lib/index.mjs';
  incomplete.nodes.delete(join(incomplete.root, missing));
  await assertInstallBlocked(
    incomplete,
    memory(),
    'PACKAGE_RESOURCE',
    `.agents/${missing}`,
  );
});

test('installation rejects bundled test fixtures before writing', async () => {
  const source = bundledSkills(2);
  const file = 'skills/conventions-build/scripts/tests/fixture.mjs';
  source.put(file, 'fixture');
  await assertInstallBlocked(
    source,
    memory(),
    'PACKAGE_RESOURCE',
    '.agents/' + file,
  );
});

test('a hard-linked project file blocks repairs to other managed skills', async () => {
  const source = bundledSkills(2);
  const project = memory();
  assert.equal((await installFrom(source, project, false)).exitCode, 0);
  const drift = '.agents/skills/conventions-write/references/note.md';
  const shared = '.agents/skills/conventions-build/scripts/lib/index.mjs';
  project.put(drift, 'pending repair');
  project.nodes.get(join(project.root, shared)).nlink = 2;
  project.writes.length = 0;
  await assertInstallBlocked(source, project, 'PATH_UNSAFE', shared);
  assert.equal(project.text(drift), 'pending repair');
});

test('install previews creation and removes managed 2.1.0 tests while preserving authored files', async () => {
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
    'src/templates/skills/conventions-build/SKILL.md': 'source',
    'src/tests/skills/conventions-build/scripts/build-agents.test.mjs': 'test',
    'AGENTS.md': '# Handwritten instructions.',
    '.git/HEAD': 'ref: refs/heads/main\n',
  };
  for (const [path, source] of Object.entries(authored)) fs.put(path, source);
  const obsolete = [
    'build/unwanted.txt',
    'build/scripts/tests/build-agents.test.mjs',
    'write/scripts/tests/examples.test.mjs',
    'write/references/cases/old/corrected/example.md',
    'optimize/scripts/tests/examples.test.mjs',
    'optimize/scripts/tests/memory.mjs',
    'optimize/scripts/tests/review-filter.test.mjs',
  ].map((p) => '.agents/skills/conventions-' + p);
  for (const path of obsolete) fs.put(path, 'obsolete');
  const empty = join(
    fs.root,
    '.agents/skills/conventions-write/references/cases/old/empty',
  );
  fs.io.mkdir(empty);
  const { names } = fs.io;
  let visits = 0;
  fs.io.names = (path) => {
    if (path === empty) visits++;
    return names(path);
  };
  await run(fs, 'install', preview);
  assert.equal(visits, 1);
  fs.io.names = names;
  const removed = await refresh(fs, authored);
  assert.ok(!fs.nodes.has(empty));
  for (const path of obsolete) {
    assert.ok(
      removed.some((c) => c.path === path && c.action === 'delete'),
      path,
    );
    assert.equal(fs.nodes.has(join(fs.root, path)), false);
  }
});

test('regular files cannot occupy packaged skill directories', async () => {
  for (const id of PRODUCT_SKILLS) {
    const path = `.agents/skills/${id}`;
    const fs = memory({ [path]: 'Protected authored file.\n' });

    for (const mode of [preview, {}]) {
      await blocked(fs, 'install', 'PATH_TYPE', mode);
      assert.equal(fs.text(path), 'Protected authored file.\n');
    }
  }
});

test('install replaces proven managed file and directory topologies without adopting unrelated paths', async () => {
  const fs = memory();
  await run(fs, 'install');
  const id = 'conventions-build',
    base = `.agents/skills/${id}`;
  fs.put(`${base}/support/item.mjs`, 'obsolete support');

  for (const [path, text] of [
    ['support', 'one regular file'],
    ['support/item.mjs', 'nested again'],
  ]) {
    const skills = structuredClone(resources.skills);
    skills[id][path] = bytes(text);
    await run(fs, 'install', {}, 0, { ...resources, skills });
    assert.equal(fs.text(base + '/' + path), text);
  }
  fs.put('.agents/skills/unrelated/support', 'authored');
  await run(fs, 'install');
  assert.equal(fs.text('.agents/skills/unrelated/support'), 'authored');
});

test('installation repairs missing skill resources and ensures the convention directory', async () => {
  const base = `.agents/skills/${PRODUCT_SKILLS[0]}`;
  const state = memory({
    [`${base}/SKILL.md`]: resources.skills[PRODUCT_SKILLS[0]]['SKILL.md'],
    'AGENTS.md': '# Authored root',
  });

  const changes = await refresh(state);
  assert.ok(changes.some((c) => c.path.endsWith('scripts/build-agents.mjs')));
  assert.equal(state.text('AGENTS.md'), '# Authored root');
  await run(state, 'install');
  assert.equal(
    state.io.info(join(state.root, 'conventions/rules')).kind,
    'directory',
  );
});

test('recognized installation can recover a sibling without an entry, but ambiguous entries remain protected', async () => {
  const [id, other] = PRODUCT_SKILLS;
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
    '---\nname: conventions-build\nmetadata: {generatedBy: "@devel-solid/conventions", generatorVersion: invalid}\n---\n',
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
  const changes = await refresh(fs, authored);
  assert.ok(changes.some((c) => c.path === optimize + '/SKILL.md'));
  for (const [path, value] of Object.entries(
    resources.skills['conventions-optimize'],
  ))
    assert.deepEqual(fs.io.read(join(fs.root, optimize, path)), value);
  return changes;
}

test('install restores a missing refactoring skill without changing authored inputs', async () => {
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
  for (const id of ['conventions-write', 'conventions-build'])
    for (const [path, content] of Object.entries(resources.skills[id]))
      fs.put(`.agents/skills/${id}/${path}`, content);

  const changes = await restoreOptimize(fs, files);
  assert.ok(
    changes.some(
      (c) => c.path === optimize + '/references/refactoring-examples.md',
    ),
  );
  assert.ok(changes.every((c) => c.path.startsWith(optimize + '/')));
});

test('install adds the optimization skill while preserving the former skill tree', async () => {
  const former = '.agents/skills/agentscli-optimize-conventions';
  const formerFiles = {
    [`${former}/SKILL.md`]: skill(
      'agentscli-optimize-conventions',
      'license: MIT\nmetadata:\n  generatedBy: "@devel-solid/agentscli"\n  generatorVersion: "0.8.3"\n',
    ),
    [`${former}/scripts/review-conventions.mjs`]: bytes(
      'export const oldReview = true;',
    ),
    [`${former}/references/local-note.md`]: bytes(
      'Preserve this local edit.\r\n',
    ),
  };
  const fs = memory({
    ...formerFiles,
    '.agents/skills/conventions-build/SKILL.md':
      resources.skills['conventions-build']['SKILL.md'],
  });

  const changes = await restoreOptimize(fs, formerFiles);
  assert.ok(changes.every((c) => !c.path.startsWith(former + '/')));
});

test('a foreign refactoring entrypoint blocks installation before any writes', async () => {
  const path = '.agents/skills/conventions-optimize/SKILL.md';
  const fs = memory({
    '.agents/skills/conventions-build/SKILL.md':
      resources.skills['conventions-build']['SKILL.md'],
    [path]: '# Locally authored refactoring procedure',
  });

  for (const mode of [preview, {}])
    await blocked(fs, 'install', 'SKILL_CONFLICT', mode);
  assert.equal(fs.text(path), '# Locally authored refactoring procedure');
});

test('install adopts empty targets, diagnoses invalid authored content and preserves its bytes', async () => {
  const fs = memory();
  const base = `.agents/skills/${PRODUCT_SKILLS[0]}`;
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
  for (const options of [preview, {}]) {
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
  for (const id of PRODUCT_SKILLS) {
    for (const file of [
      null,
      ...Object.keys(resources.skills[id]).filter(
        (p) => p !== 'references/note.md',
      ),
    ]) {
      const fs = memory();
      const data = structuredClone(resources);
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
  for (const override of [{ kind: 'link' }, { nlink: 2 }, { kind: 'other' }]) {
    const id = PRODUCT_SKILLS[0];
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
