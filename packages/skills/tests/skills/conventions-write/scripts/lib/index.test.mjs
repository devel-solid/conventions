import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convention,
  memory,
  render,
} from '@devel-solid/conventions-utils/testing';
import {
  validate,
  sync,
} from '../../../../../src/skills/conventions-write/scripts/lib/index.mjs';

test('Write validates locally and indexes an edited trigger alongside the other rules', () => {
  const path = 'conventions/rules/testing/testing.md';
  const other = {
    path: 'conventions/rules/api/errors.md',
    text: convention('Errors'),
  };
  const text = convention();
  const state = memory({
    [path]: text,
    [other.path]: other.text,
    'AGENTS.md': render([{ path, text }, other]),
  });
  const options = { repoRoot: state.root };
  const dependencies = { io: state.io };
  assert.equal(validate(options, dependencies).exitCode, 0);
  assert.deepEqual(state.writes, []);
  const edited = convention('Testing', 'Read when adding regression tests.');
  state.put(path, edited);
  const response = sync(options, dependencies);
  assert.equal(response.exitCode, 0);
  assert.deepEqual(response.result.changes, [
    { path: 'AGENTS.md', action: 'update', status: 'completed' },
  ]);
  assert.equal(
    state.text('AGENTS.md'),
    render([{ path, text: edited }, other]),
  );
});
