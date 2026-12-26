import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../fixture.mjs';

test('dogfood runs the built installer once and stops if the build fails', (t) => {
  const { root, run } = fixture(t);
  const build = 'pnpm dev:build';
  const install = process.execPath + ' dist/cli.js install --repo-root ' + root;
  const refresh = (status) =>
    run('dev:dogfood', [], { commands: { [build]: status, [install]: 0 } });
  const ok = refresh(0);
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(ok.stdout.trim().split('\n'), [build, install]);
  const failed = refresh(7);
  assert.equal(failed.status, 7, failed.stderr);
  assert.equal(failed.stdout.trim(), build);
});
