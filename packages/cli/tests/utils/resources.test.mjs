import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from '@devel-solid/conventions-utils/testing';
import { install } from '../../src/commands/install.mjs';
import { readPackageResources } from '../../src/utils/resources.mjs';
import { createResources } from './operations.mjs';

function bundledSkills(nlink = 1) {
  const resources = createResources();
  const source = memory();
  for (const [file, content] of Object.entries(resources.conventions))
    source.put('conventions/' + file, content, { nlink });
  for (const [id, files] of Object.entries(resources.skills))
    for (const [path, content] of Object.entries(files))
      source.put(`skills/${id}/${path}`, content, { nlink });
  return source;
}

function installFrom(source, project, dryRun) {
  const resources = createResources();
  return install(
    { repoRoot: project.root, dryRun },
    {
      io: project.io,
      get resources() {
        return readPackageResources(
          source.io,
          source.root,
          resources.inventory,
        );
      },
    },
  );
}

test('bundled assets produce identical previews for copies and hard links', async () => {
  const resources = createResources();
  const copies = bundledSkills();
  const linked = bundledSkills(2);
  const project = memory();
  assert.deepEqual(
    readPackageResources(linked.io, linked.root, resources.inventory),
    resources,
  );
  const preview = await installFrom(copies, project, true);
  assert.equal(preview.exitCode, 0);
  assert.ok(preview.result.changes.length);
  assert.deepEqual(await installFrom(linked, project, true), preview);
  assert.deepEqual(project.writes, []);
  assert.deepEqual(copies.writes, []);
  assert.deepEqual(linked.writes, []);
});

test('hard-linked package files install independently and only once', async () => {
  const resources = createResources();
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
  assert.deepEqual(
    readPackageResources(source.io, source.root, resources.inventory),
    resources,
  );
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
    ['skills/conventions-optimize/scripts/lib', 'link'],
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
  const missing = 'skills/conventions-optimize/scripts/lib/index.mjs';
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
  const file = 'skills/conventions-optimize/scripts/tests/fixture.mjs';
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
  const shared = '.agents/skills/conventions-optimize/scripts/lib/index.mjs';
  project.put(drift, 'pending repair');
  project.nodes.get(join(project.root, shared)).nlink = 2;
  project.writes.length = 0;
  await assertInstallBlocked(source, project, 'PATH_UNSAFE', shared);
  assert.equal(project.text(drift), 'pending repair');
});
