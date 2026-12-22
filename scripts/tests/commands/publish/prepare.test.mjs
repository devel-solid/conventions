import assert from 'node:assert/strict';
import test from 'node:test';
import { publisher, base, target } from './tools.mjs';

test('preparation checks the target before dogfood and stops on failure', (t) => {
  const { invoke } = publisher(t);
  const dogfood = 'pnpm run dev:dogfood';
  const check = 'pnpm run dev:check';
  const prepare = (args, patch, error) =>
    invoke(
      'publish:prepare',
      args,
      { [dogfood]: '', [check]: '', ...patch },
      error,
    );
  const args = [base, target];
  const { calls, result } = prepare(args);
  assert.equal(result.version.after, target);
  assert.deepEqual(
    calls.filter((c) => c.startsWith('pnpm run')),
    [dogfood, check],
  );
  for (const invalid of [[base], [base, '1.1.1'], [...args, 'extra']])
    assert.ok(!prepare(invalid, {}, /Expected/).calls.includes(dogfood));
  for (const failed of [dogfood, check]) {
    const attempt = prepare(args, { [failed]: null }, /failed/);
    assert.equal(attempt.calls.at(-1), failed);
    assert.equal(attempt.result, undefined);
  }
});
