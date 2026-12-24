import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from './memory.mjs';
import { run, convention, bytes } from './operations.mjs';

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
