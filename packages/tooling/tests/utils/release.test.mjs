import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkVersion,
  getCliFilter,
  livePackage,
  versionAt,
  increases,
  requireUnused,
} from '../../src/utils/release.mjs';

test('each CLI filter selects exactly the public package even after another caller edits its arguments', () => {
  const filter = getCliFilter();
  filter[1] = 'other';
  filter.pop();
  assert.deepEqual(getCliFilter(), [
    '--filter',
    '@devel-solid/conventions',
    '--fail-if-no-match',
  ]);
});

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

test('a new version must be free on GitHub and npm and newer than latest', () => {
  const registry = {
    name: '@devel-solid/conventions',
    'dist-tags': { latest: '1.0.9' },
    versions: { '1.0.9': {}, '1.1.0': {} },
  };
  requireUnused('1.0.10', registry, false);
  assert.throws(() => requireUnused('1.0.10', registry, true), /Occupied/);
  assert.throws(() => requireUnused('1.1.0', registry, false), /Occupied/);
  assert.throws(() => requireUnused('1.0.8', registry, false), /regression/);
  assert.throws(() => requireUnused('1.0.10', {}, false));
});

const base = 'a'.repeat(40);
const head = 'b'.repeat(40);
function versions() {
  const pkg = { name: '@devel-solid/conventions', version: '1.0.9' };
  return { pkg, next: { ...pkg, version: '1.0.10' } };
}

function history(revisions) {
  return ([command, path, ...args]) => {
    if (command === 'ls-tree') {
      const [, , revision] = args;
      return Object.keys(revisions[revision]).join('\0') + '\0';
    }
    assert.equal(command, 'show');
    const [revision, file] = path.split(':');
    return JSON.stringify(revisions[revision][file]);
  };
}

function workspace(pkg, directory = 'cli') {
  return {
    'package.json': { private: true, version: '99.0.0' },
    [`packages/${directory}/package.json`]: pkg,
  };
}

function compare(candidate, target, main = versions().pkg) {
  return checkVersion(
    [base, head, target],
    history({
      [base]: workspace(main),
      [head]: workspace(candidate),
    }),
  );
}

test('release comparisons locate the CLI independently of the member directory', () => {
  const { pkg, next } = versions();
  const git = history({
    [base]: workspace(pkg, 'component'),
    [head]: {
      ...workspace(next, 'product'),
      'packages/component/package.json': {
        name: 'component',
        version: '8.1.2',
        private: true,
      },
      'packages/component/tests/package.json': next,
    },
  });
  assert.deepEqual(checkVersion([base, head, next.version], git), {
    base,
    head,
    before: pkg.version,
    after: next.version,
  });
});

test('invalid workspace identities identify the affected revision', () => {
  const { pkg } = versions();
  const root = { 'package.json': { private: true } };
  for (const state of [
    root,
    { 'packages/cli/package.json': pkg },
    { 'package.json': pkg },
    { ...workspace(pkg), 'package.json': { private: false } },
    { ...workspace(pkg), 'package.json': { ...pkg, private: true } },
    workspace({ ...pkg, private: true }),
    { ...workspace(pkg), 'packages/other/package.json': pkg },
    {
      ...workspace(pkg),
      'packages/other/package.json': { ...pkg, private: true },
    },
  ]) {
    assert.throws(
      () => versionAt(head, history({ [head]: state })),
      new RegExp('Expected .* at ' + head),
    );
  }
  assert.throws(
    () => versionAt(base, () => 'package.json\0package.json\0'),
    new RegExp('private workspace root .*' + base),
  );
});

test('metadata changes require the same advancing target as product changes', () => {
  const { pkg, next } = versions();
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
  const { pkg, next } = versions();
  const git = history({ [base]: workspace(pkg) });
  const current = (candidate) => (args) => {
    assert.deepEqual(args, [
      '--filter',
      pkg.name,
      '--fail-if-no-match',
      'pkg',
      'get',
      'name',
      'version',
      'private',
      'license',
      'bin',
      'publishConfig',
      '--json',
    ]);
    return JSON.stringify({
      [pkg.name]: { bin: { conventions: 'entry.js' }, ...candidate },
    });
  };
  const candidate = livePackage(current(next));
  const args = [base, 'worktree', next.version];
  assert.equal(checkVersion(args, git, candidate).after, next.version);
  assert.throws(
    () => checkVersion([base, 'worktree'], git, candidate),
    /VERSION/,
  );
  assert.throws(
    () => checkVersion([base, 'worktree', '1.0.11'], git, candidate),
    /Expected release/,
  );
  assert.throws(
    () => checkVersion(args, git, livePackage(current(pkg))),
    /advance main/,
  );
  assert.throws(
    () => livePackage(current({ ...next, private: true })),
    /public CLI/,
  );
});

test('unknown revisions and invalid manifests cannot authorize publication', () => {
  const { pkg, next } = versions();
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
    () =>
      checkVersion([base, head, next.version], ([op]) =>
        op === 'ls-tree' ? 'package.json' : '{',
      ),
    SyntaxError,
  );
});
