import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkVersion,
  increases,
  requireUnused,
} from '../../helpers/release.mjs';

test('version comparison distinguishes numeric advances, equality and regressions', () => {
  for (const [before, after] of [
    ['1.0.9', '1.0.10'],
    ['1.9.12', '1.10.0'],
    ['1.99.99', '2.0.0'],
  ]) {
    assert.equal(increases(before, after), true);
    assert.equal(increases(after, after), false);
    assert.throws(() => increases(after, before), /regression/);
  }
  for (const invalid of [
    null,
    1,
    '',
    '1.02.3',
    '1.2',
    '1.0.0-beta',
    'v1.2.3',
    '9007199254740992.0.0',
  ]) {
    assert.throws(() => increases(invalid, '1.2.3'));
    assert.throws(() => increases('1.2.3', invalid));
  }
});

const registry = {
  name: '@devel-solid/conventions',
  'dist-tags': { latest: '1.0.9' },
  versions: { '1.0.9': {}, '1.1.0': {} },
};
test('a new version must be free on GitHub and npm and newer than latest', () => {
  requireUnused('1.0.10', registry, false);
  assert.throws(() => requireUnused('1.0.10', registry, true), /Occupied/);
  assert.throws(() => requireUnused('1.1.0', registry, false), /Occupied/);
  assert.throws(() => requireUnused('1.0.8', registry, false), /regression/);
  assert.throws(() => requireUnused('1.0.10', {}, false));
});

const base = 'a'.repeat(40);
const head = 'b'.repeat(40);
const pkg = { name: '@devel-solid/conventions', version: '1.0.9' };

const next = { ...pkg, version: '1.0.10' };

function compare(candidate, target, main = pkg) {
  return checkVersion([base, head, target], ([command, path]) => {
    assert.equal(command, 'show');
    assert.ok([base, head].some((sha) => path === sha + ':package.json'));
    return JSON.stringify(path === base + ':package.json' ? main : candidate);
  });
}

test('metadata changes require the same advancing target as product changes', () => {
  const metadata = { ...pkg, os: ['linux', 'darwin'] };
  assert.throws(() => compare(metadata, pkg.version), /advance main/);
  assert.deepEqual(
    compare({ ...metadata, version: next.version }, next.version),
    {
      base,
      head,
      before: pkg.version,
      after: next.version,
    },
  );
  assert.throws(() => compare(next, '1.0.11'), /Expected release/);
  assert.throws(() => compare(pkg, pkg.version, next), /regression/);
});

test('resuming a prepared worktree verifies the same target without a second bump', () => {
  const git = () => JSON.stringify(pkg);
  const io = {
    lstatSync: () => ({ isFile: () => true }),
    readFileSync: () => JSON.stringify(next),
  };
  const args = [base, 'worktree', next.version];
  assert.equal(checkVersion(args, git, io).after, next.version);
  assert.throws(() => checkVersion([base, 'worktree'], git, io), /VERSION/);
  assert.throws(
    () => checkVersion([base, 'worktree', '1.0.11'], git, io),
    /Expected release/,
  );
  assert.throws(
    () => checkVersion(args, git, { ...io, readFileSync: git }),
    /advance main/,
  );
  assert.throws(
    () =>
      checkVersion(args, git, {
        lstatSync: () => ({ isFile: () => false }),
      }),
    /Unsafe/,
  );
});

test('unknown revisions and invalid manifests cannot authorize publication', () => {
  for (const args of [
    [base],
    [base, head],
    ['worktree', head, next.version],
    [base, 'main', next.version],
    [base, head, next.version, 'extra'],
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
    assert.throws(() => compare(invalid, next.version));
    assert.throws(() => compare(next, next.version, invalid));
  }
  assert.throws(
    () => checkVersion([base, head, next.version], () => '{'),
    SyntaxError,
  );
});
