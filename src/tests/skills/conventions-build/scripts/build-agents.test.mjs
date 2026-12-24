import assert from 'node:assert/strict';
import test from 'node:test';
import { run } from '../../../../templates/skills/conventions-build/scripts/build-agents.mjs';
import { memory } from '../../../cli/helpers/memory.mjs';
import { convention, render } from '../../../cli/helpers/operations.mjs';

test('sync indexes a rule at its current topic after a move', async () => {
  const oldPath = 'conventions/rules/git/commits.md';
  const newPath = 'conventions/rules/delivery/commits.md';
  const text = convention('Commits');
  const state = memory({
    [newPath]: text,
    'AGENTS.md': render([{ path: oldPath, text }]),
  });
  const response = await run(['sync', '--repo-root', state.root], {
    io: state.io,
  });
  assert.equal(response.exitCode, 0);
  assert.equal(state.text('AGENTS.md'), render([{ path: newPath, text }]));
});

test('private argument parser rejects public commands, unknown flags and incompatible modes', async () => {
  for (const args of [
    ['install'],
    ['init'],
    ['update'],
    ['validate', '--check'],
    ['sync', '--unknown'],
    ['sync', '--json', '--json'],
    ['sync', '--dry-run', '--check'],
  ])
    assert.equal((await run(args)).exitCode, 2);
});
