import assert from 'node:assert/strict';
import test from 'node:test';
import { run } from '../../../templates/skills/conventions-build/scripts/build-agents.mjs';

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
