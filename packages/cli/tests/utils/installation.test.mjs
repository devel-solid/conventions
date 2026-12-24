import assert from 'node:assert/strict';
import test from 'node:test';
import { memory } from '@devel-solid/conventions-utils/testing';
import { operationResult } from '@devel-solid/conventions-utils';
import { inspectProject } from '../../src/utils/health.mjs';
import { applyInstallation } from '../../src/utils/installation.mjs';
import { codes, convention, createResources, run } from './operations.mjs';

test('a completed no-op reassesses the current project after preflight', async () => {
  const fs = memory();
  const resources = createResources();
  await run(fs, 'install', {}, 0, resources);
  const project = inspectProject(fs.root, { io: fs.io, resources });
  assert.deepEqual(codes(project.initial), []);
  fs.put('AGENTS.md', '# Local instructions');
  const { exitCode, result } = applyInstallation(
    project,
    operationResult('install'),
    {},
  );
  assert.equal(exitCode, 0);
  assert.deepEqual(result.changes, []);
  assert.deepEqual(codes(result), ['DOCUMENT_CONFLICT']);
  assert.deepEqual(result.health, { projected: false, exitCode: 1 });
});

test('a stale index plan cannot overwrite a concurrent edit', async () => {
  const fs = memory();
  await run(fs, 'install');
  fs.put('conventions/rules/team/testing.md', convention());
  const write = fs.io.writeExclusive;
  fs.io.writeExclusive = (path, content) => {
    write(path, content);
    fs.put('AGENTS.md', '# Concurrent edit');
  };
  const result = await run(fs, 'doctor', { fix: true }, 3);
  assert.deepEqual(codes(result), ['DESTINATION_CHANGED', 'RETRY_OPERATION']);
  assert.deepEqual(result.changes, [
    { path: 'AGENTS.md', action: 'update', status: 'pending' },
  ]);
  assert.equal(fs.text('AGENTS.md'), '# Concurrent edit');
  assert.equal(
    fs.io.names(fs.root).some((name) => name.startsWith('.tmp-')),
    false,
  );
});
