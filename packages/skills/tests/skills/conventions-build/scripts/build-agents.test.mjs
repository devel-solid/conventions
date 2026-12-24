import assert from 'node:assert/strict';
import test from 'node:test';
import { run } from '../../../../src/skills/conventions-build/scripts/build-agents.mjs';
import { memory } from '@devel-solid/conventions-utils/testing';
import { convention, render } from '@devel-solid/conventions-utils/testing';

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

test('Build validates without touching a protected index and reports operational failures', async () => {
  const { root, io, writes } = memory({ 'AGENTS.md': 'personal' });
  const args = ['validate', '--repo-root', root, '--json'];
  assert.equal((await run(args, { io })).exitCode, 0);
  io.names = () => {
    throw new TypeError('disk unavailable');
  };
  assert.equal((await run(args, { io })).exitCode, 3);
  assert.deepEqual(writes, []);
});
