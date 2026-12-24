import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from './memory.mjs';
import {
  run,
  blocked,
  check,
  convention,
  skill,
  assertFiles,
} from './operations.mjs';

const packageManifest = JSON.stringify({
  name: '@devel-solid/conventions',
  bin: { conventions: 'dist/cli.js' },
});

test('the public source package installs skills and synchronizes its own authored conventions', async () => {
  const authored = convention().replaceAll('\n', '\r\n');
  const files = {
    'package.json': packageManifest,
    'conventions/rules/testing/testing.md': authored,
    '.agents/skills/conventions-publish/SKILL.md': skill('conventions-publish'),
  };
  const fs = memory(files);
  await run(fs, 'validate');
  await run(fs, 'install');
  await run(fs);
  await run(fs, 'sync', check);
  assert.equal((await run(fs)).changes.length, 0);
  assertFiles(fs, files);
  fs.put(
    'conventions/rules/testing/testing.md',
    convention('Testing', 'Read when checking changes.'),
  );
  await run(fs, 'sync');
  assert.match(fs.text('AGENTS.md'), /Read when checking changes/);
});

test('installed package targets and descendants are protected before mutation', async () => {
  for (const location of [
    'node_modules/@devel-solid/conventions',
    'node_modules/conventions',
  ]) {
    const fs = memory({ [`${location}/package.json`]: packageManifest });
    fs.put(`${location}/nested/project.txt`, 'Preserved');
    for (const target of [location, `${location}/nested`])
      for (const command of ['install', 'sync', 'validate']) {
        await blocked(fs, command, 'PACKAGE_TARGET', {
          repoRoot: join(fs.root, target),
        });
      }
    await run(fs);
    assert.equal(fs.text(`${location}/nested/project.txt`), 'Preserved');
  }
});

test('safe path preflight rejects symlinks, hardlinks, and portable aliases before mutation', async () => {
  for (const overrides of [{ kind: 'link' }, { nlink: 2 }]) {
    const fs = memory();
    fs.put('conventions/rules/testing/testing.md', convention(), overrides);
    await blocked(fs, 'sync');
  }
  const fs = memory({
    'Conventions/rules/testing/testing.md': convention(),
  });
  await blocked(fs, 'sync');
  const collision = memory({
    'conventions/rules/team/testing.md': convention(),
    'conventions/rules/TEAM/other.md': convention('Other'),
  });
  await blocked(collision, 'sync', 'PATH_ALIAS');
});
