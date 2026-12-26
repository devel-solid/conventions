import assert from 'node:assert/strict';
import test from 'node:test';
import { sync, validate } from '../../../src/utils/runtime.mjs';
import { memory } from './memory.mjs';

test('named operations reject unsafe project roots before access', () => {
  const { root, io, nodes, writes } = memory();
  nodes.set(root, { kind: 'link' });
  for (const operation of [validate, sync]) {
    const { exitCode, result } = operation({ repoRoot: root }, { io });
    assert.equal(exitCode, 2);
    assert.equal(result.diagnostics[0].code, 'ROOT');
  }
  assert.deepEqual(writes, []);
});

test('operational errors inside validation retain their classification', () => {
  const { root, io } = memory();
  io.names = () => {
    throw new TypeError('read failed');
  };
  const { exitCode, result } = validate({ repoRoot: root }, { io });
  assert.equal(exitCode, 3);
  assert.equal(result.diagnostics[0].code, 'IO_FAILURE');
});
