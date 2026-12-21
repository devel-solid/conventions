import assert from 'node:assert/strict';
import test from 'node:test';
import { evidence } from '../../../scripts/push-evidence.mjs';

test('private validation references are single-use, bounded and revocable', () => {
  const tree = 'b'.repeat(40);
  const checked = { tree };
  let time = 0;
  const files = new Map();
  const store = evidence(
    () => '/git',
    {
      writeFileSync: (p, s) => files.set(p, s),
      readFileSync: (p) => files.get(p),
      lstatSync: (p) => {
        assert.ok(files.has(p));
        return {
          isFile: () => true,
          nlink: 1,
          uid: process.getuid(),
          mode: 0o600,
        };
      },
      unlinkSync: (p) => files.delete(p),
    },
    () => time,
  );
  const id = store.issue(checked);
  assert.equal(store.take(id).tree, tree);
  assert.throws(() => store.take(id));
  const stale = store.issue(checked);
  time += 900000;
  assert.throws(() => store.take(stale), /Expired/);
  const cancelled = store.issue(checked);
  store.discard(cancelled);
  assert.throws(() => store.take(cancelled));
  assert.throws(() => store.take('../anything'), /Invalid/);
});
