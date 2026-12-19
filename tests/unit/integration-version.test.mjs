import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkVersion } from '../../.agents/skills/conventions-ci/scripts/check-version.mjs';

const base = 'a'.repeat(40);
const head = 'b'.repeat(40);
const pkg = { name: '@devel-solid/conventions', version: '1.0.9' };

function compare(candidate, options = [], main = pkg) {
  return checkVersion([base, head, ...options], ([command, path]) => {
    assert.equal(command, 'show');
    assert.ok([base, head].some((sha) => path === sha + ':package.json'));
    return JSON.stringify(path === base + ':package.json' ? main : candidate);
  });
}

test('integration permits metadata edits while preserving the version', () => {
  assert.deepEqual(compare({ ...pkg, os: ['linux', 'darwin'] }), {
    base,
    head,
    before: '1.0.9',
    after: '1.0.9',
  });
});

test('standalone preparation checks both worktree and staged versions', () => {
  const git = () => JSON.stringify(pkg);
  const next = { ...pkg, version: '1.0.10' };
  const io = {
    lstatSync: () => ({ isFile: () => true }),
    readFileSync: () => JSON.stringify(next),
  };
  const args = [base, 'worktree'];
  const unchanged = { ...io, readFileSync: git };
  const staged = ([, path]) =>
    JSON.stringify(path === ':package.json' ? next : pkg);
  assert.equal(checkVersion(args, git, unchanged).after, pkg.version);
  assert.throws(() => checkVersion(args, staged, unchanged), /Staged version/);
  assert.equal(
    checkVersion([...args, next.version], git, io).after,
    next.version,
  );
  assert.throws(() => checkVersion(args, git, io), /would publish/);
  assert.throws(
    () =>
      checkVersion([base, 'worktree'], git, {
        lstatSync: () => ({ isFile: () => false }),
      }),
    /Unsafe/,
  );
});

test('unknown revisions and invalid manifests cannot authorize integration', () => {
  for (const args of [
    [base],
    ['worktree', head],
    [base, 'main'],
    [base, head, '1.0.10', 'extra'],
  ]) {
    assert.throws(
      () => checkVersion(args, () => JSON.stringify(pkg)),
      /Expected/,
    );
  }
  for (const invalid of [
    null,
    { ...pkg, name: 'other' },
    ...[undefined, '1.0', '01.0.9', '1.0.9-beta', 1].map((version) => ({
      ...pkg,
      version,
    })),
  ]) {
    assert.throws(() => compare(invalid));
    assert.throws(() => compare(pkg, [], invalid));
  }
  assert.throws(() => checkVersion([base, head], () => '{'), SyntaxError);
});

test('only the exact advancing release target permits a version change', () => {
  const next = { ...pkg, version: '1.0.10' };
  assert.throws(() => compare(next), /would publish/);
  assert.throws(() => compare(next, ['1.0.11']), /Expected release/);
  assert.equal(compare(next, [next.version]).after, next.version);
  assert.throws(() => compare(next, [next.version], next), /advance main/);
  assert.throws(() => compare(pkg, [], next), /regression/);
  assert.throws(() => compare(pkg, [pkg.version], next), /regression/);
});
