import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture } from '../../fixture.mjs';

test('dogfood builds then installs once including index synchronization', (t) => {
  const { run } = fixture(t);
  const commands = {
    'pnpm run dev:build': 0,
    [process.execPath + ' dist/cli.js install --repo-root .']: 0,
  };
  const result = run('dev:dogfood', [], { commands });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split('\n'), Object.keys(commands));
});
