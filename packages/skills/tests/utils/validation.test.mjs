import test from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '@devel-solid/conventions-utils';
import { memory } from '@devel-solid/conventions-utils/testing';
import { checkInputs } from '../../src/utils/validation.mjs';

test('authorship and review require a unique project root and reject repeated flags', () => {
  for (const args of [
    [],
    ['--repo-root', ' '],
    ['--repo-root', '.', '--repo-root', '.'],
    ['--repo-root', '.', '--json', '--json'],
    ['--check'],
  ]) {
    const { exitCode, result } = checkInputs(
      () => assert.fail('unexpected validation'),
      args,
    );
    assert.equal(exitCode, 2);
    assert.equal(result.diagnostics[0].code, 'USAGE');
  }
});

test('input checks ignore root ownership and distinguish internal failures from usage', () => {
  const { root, io, writes } = memory({ 'AGENTS.md': 'handwritten' });
  const run = () =>
    checkInputs(validate, ['--repo-root', root, '--json'], { io });
  assert.equal(run().exitCode, 0);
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
