import test from 'node:test';
import assert from 'node:assert/strict';
import { publisher, base, head, createRelease } from './tools.mjs';
import { createPreflight } from './preflight.mjs';

test('watch waits for registration and stops on a conflicting, failed or missing check', (t) => {
  const release = createRelease();
  const { pr, check } = createPreflight();
  const { invoke } = publisher(t);
  const watch = (value, error, status = '') =>
    invoke(
      'tooling-publish-watch',
      release.slice(0, -1),
      { 'gh pr view': value, 'gh pr checks': status },
      error,
    ).calls;
  const pending = { ...pr, statusCheckRollup: [] };
  const calls = watch({ queue: [pending, pr] });
  assert.equal(calls.at(-1), 'gh pr checks 4 --required --watch');
  assert.equal(calls.filter((c) => c.startsWith('gh pr view')).length, 2);
  for (const patch of [
    { state: 'CLOSED' },
    { baseRefOid: head },
    { headRefOid: base },
    { statusCheckRollup: [check, check] },
  ]) {
    assert.equal(
      watch({ ...pr, ...patch }, /closed|Ambiguous/).filter((c) =>
        c.startsWith('gh pr view'),
      ).length,
      1,
    );
  }
  watch(pr, /monitoring stopped/, null);
  watch(pending, /Resume discovery/);
});
