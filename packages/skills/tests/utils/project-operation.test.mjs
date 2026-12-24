import test from 'node:test';
import assert from 'node:assert/strict';
import { validate, sync } from '@devel-solid/conventions-utils';
import { memory } from '@devel-solid/conventions-utils/testing';
import { executeOperation } from '../../src/utils/project-operation.mjs';

test('authorship and review require a unique project root and reject repeated flags', () => {
  for (const command of ['validate', 'sync'])
    for (const args of [
      [],
      ['--repo-root', ' '],
      ['--repo-root', '.', '--repo-root', '.'],
      ['--repo-root', '.', '--json', '--json'],
      ['--repo-root', '.', '--check'],
      ['--repo-root', '.', '--dry-run'],
      ['--repo-root', '.', 'sync'],
    ]) {
      const { exitCode, result } = executeOperation(
        command,
        () => assert.fail('unexpected execution'),
        args,
      );
      assert.equal(exitCode, 2);
      assert.equal(result.command, command);
      assert.equal(result.diagnostics[0].code, 'USAGE');
    }
});

test('input checks ignore root ownership and distinguish internal failures from usage', () => {
  const { root, io, writes } = memory({ 'AGENTS.md': 'handwritten' });
  const run = () =>
    executeOperation('validate', validate, ['--repo-root', root, '--json'], {
      io,
    });
  assert.equal(run().exitCode, 0);
  const blocked = executeOperation(
    'sync',
    sync,
    ['--repo-root', root, '--json'],
    { io },
  );
  assert.equal(blocked.exitCode, 2);
  assert.equal(blocked.result.diagnostics[0].code, 'DOCUMENT_CONFLICT');
  assert.equal(blocked.result.diagnostics[0].path, 'AGENTS.md');
  io.names = () => {
    throw new TypeError('disk unavailable');
  };
  const { exitCode, result } = run();
  assert.equal(exitCode, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(result.diagnostics)), [
    { code: 'IO_FAILURE', message: 'disk unavailable' },
  ]);
  assert.deepEqual(writes, []);
});
