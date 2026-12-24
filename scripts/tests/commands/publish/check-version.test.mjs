import test from 'node:test';
import assert from 'node:assert/strict';
import { publisher, base } from './tools.mjs';

test('check the target worktree version against the base revision', (t) => {
  const { invoke } = publisher(t);
  assert.equal(
    invoke('publish:check-version', [base, 'worktree', '1.1.0']).result.before,
    '1.0.0',
  );
});
