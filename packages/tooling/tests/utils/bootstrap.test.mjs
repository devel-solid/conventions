import assert from 'node:assert/strict';
import { test } from 'node:test';

test('importing bootstrap needs no invocation directory and only explicit initialization changes it', async (t) => {
  const original = process.cwd();
  const invocation = process.env.INIT_CWD;
  delete process.env.INIT_CWD;
  t.after(() => {
    if (invocation !== undefined) process.env.INIT_CWD = invocation;
    process.chdir(original);
  });
  const { initializeCheckout } = await import('../../src/utils/bootstrap.mjs');
  assert.equal(process.cwd(), original);
  initializeCheckout(import.meta.dirname);
  assert.equal(process.cwd(), import.meta.dirname);
});
