import assert from 'node:assert/strict';
import test from 'node:test';
import { publisher, base, target } from './tools.mjs';

test('preparation checks the target before dogfood and stops on failure', (t) => {
  const { invoke } = publisher(t);
  const dogfood = 'pnpm tools repository dogfood';
  const check = 'pnpm tools repository check';
  const prepare = (args, patch, error) =>
    invoke('prepare', args, { [dogfood]: '', [check]: '', ...patch }, error);
  const args = [base, target];
  const { calls, result, stderr } = prepare(args, {
    [dogfood]: { progress: 'building\n' },
    [check]: { progress: 'checking\n' },
  });
  assert.equal(result.version.after, target);
  assert.equal(stderr, 'building\nchecking\n');
  assert.deepEqual(
    calls.filter((c) => c.startsWith('pnpm tools ')),
    [dogfood, check],
  );
  for (const invalid of [
    ['main', target],
    [base, '1.1.1'],
  ])
    assert.ok(!prepare(invalid, {}, /Expected/).calls.includes(dogfood));
  for (const failed of [dogfood, check]) {
    const attempt = prepare(args, { [failed]: null }, /failed/);
    assert.equal(attempt.calls.at(-1), failed);
    assert.equal(attempt.result, undefined);
  }
  const failure = invoke(
    'prepare',
    args,
    { [dogfood]: '', [check]: { progress: 'checking\n', exitCode: 7 } },
    /failed/,
    7,
  );
  assert.match(failure.stderr, /^checking\n/);
  assert.equal(failure.result, undefined);
});
