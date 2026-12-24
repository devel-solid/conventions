import assert from 'node:assert/strict';
import test from 'node:test';
import { publisher, base, target } from './tools.mjs';

test('preparation checks the target before dogfood and stops on failure', (t) => {
  const { invoke } = publisher(t);
  const dogfood =
    'pnpm --filter @devel-solid/conventions --fail-if-no-match run dogfood';
  const check = 'pnpm run check';
  const prepare = (args, patch, error) =>
    invoke(
      'tooling-publish-prepare',
      args,
      { [dogfood]: '', [check]: '', ...patch },
      error,
    );
  const args = [base, target];
  const { calls, result } = prepare(args);
  assert.equal(result.version.after, target);
  assert.equal(calls.filter((c) => c.includes(' pkg get ')).length, 1);
  assert.deepEqual(
    calls.filter((c) => c.startsWith('pnpm ') && c.includes(' run ')),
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
