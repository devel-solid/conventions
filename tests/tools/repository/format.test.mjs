import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../fixture.mjs';

test('format checks and writes the same tree', (t) => {
  const { run } = fixture(t);
  for (const [args, mode] of [
    [[], '--write'],
    [['--check'], '--check'],
  ]) {
    const command = 'prettier ' + mode + ' .';
    const result = run('tools', ['repository', 'format', ...args], {
      commands: { [command]: 0 },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), command);
  }
});
