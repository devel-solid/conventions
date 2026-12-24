import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memory } from '@devel-solid/conventions-utils/testing';
import { checkResources } from '../../src/utils/check-resources.mjs';
import { convention, createResources, run } from './operations.mjs';

async function check(fs) {
  const reports = [],
    errors = [];
  const before = fs.writes.length;
  const status = await checkResources(
    fs.root,
    createResources(),
    {
      log: (text) => reports.push(JSON.parse(text)),
      error: (text) => errors.push(text),
    },
    fs.io,
  );
  assert.equal(fs.writes.length, before);
  assert.deepEqual(
    reports.map((r) => r.command),
    ['install', 'sync'],
  );
  return { status, errors, reports };
}

test('resource verification reports missing skills and index independently, without repairs', async () => {
  const fs = memory({ 'conventions/rules/testing/testing.md': convention() });
  const {
    status,
    errors,
    reports: [install, sync],
  } = await check(fs);
  assert.equal(status, 1);
  assert.match(errors[0], /Managed resources differ/);
  assert.match(errors[1], /Generated index differs/);
  for (const message of errors)
    assert.ok(
      message.includes(
        'pnpm --filter @devel-solid/conventions --fail-if-no-match run dogfood',
      ),
    );
  assert.ok(
    install.changes.some(({ path }) => path.startsWith('.agents/skills/')),
  );
  assert.deepEqual(
    sync.changes.map((c) => c.path),
    ['AGENTS.md'],
  );
  await run(fs, 'install');
  assert.equal((await check(fs)).status, 0);
});

test('verification reports project findings without restoring deleted defaults', async () => {
  const fs = memory({
    '.agents/skills/conventions-build/SKILL.md':
      createResources().skills['conventions-build']['SKILL.md'],
  });
  const {
    status,
    errors,
    reports: [install],
  } = await check(fs);
  assert.equal(status, 1);
  assert.ok(errors.some((e) => e.includes('Project health findings remain')));
  assert.ok(install.diagnostics.some((d) => d.code === 'DEFAULT_MISSING'));
  assert.ok(
    !install.changes.some((c) =>
      c.path.startsWith('conventions/rules/conventions/'),
    ),
  );
});
