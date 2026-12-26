import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  artifactName,
  integrityOf,
  checkVersion,
  livePackage,
  versionAt,
  increases,
  requireUnused,
} from '../../../scripts/utils/release.mjs';

test('live release identity belongs only to the public root', () => {
  const pkg = { ...versions().pkg, bin: { conventions: 'src/cli.mjs' } };
  const read = (patch, files = ['package.json']) =>
    livePackage({
      glob: () => files,
      read: (file) => {
        assert.equal(file, 'package.json');
        return JSON.stringify({ ...pkg, ...patch });
      },
    });
  assert.deepEqual(read({}), pkg);
  for (const patch of [{ private: true }, { name: 'other' }, { bin: {} }])
    assert.throws(() => read(patch), /public CLI/);
  for (const paths of [[], ['package.json', 'packages/test/package.json']])
    assert.throws(() => read({}, paths), /only the root/);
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
    { base, head, target },
    history({
      [base]: { 'package.json': main },
      [head]: { 'package.json': candidate },
    }),
  );
}

test('release comparisons support a historical member base and a root head', () => {
  const { pkg, next } = versions();
  const git = history({
    [base]: workspace(pkg, 'component'),
    [head]: { 'package.json': next },
  });
  assert.deepEqual(checkVersion({ base, head, target: next.version }, git), {
    base,
    head,
    before: pkg.version,
    after: next.version,
  });
});

test('invalid historical identities identify the affected revision', () => {
  const { pkg } = versions();
  const root = { 'package.json': { private: true } };
  for (const state of [
    root,
    { 'packages/cli/package.json': pkg },
    { 'package.json': { ...pkg, private: true } },
    { 'package.json': pkg, 'packages/other/package.json': pkg },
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
    new RegExp('Expected .* at ' + base),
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
  const release = { base, head: 'worktree', target: next.version };
  assert.equal(checkVersion(release, git, next).after, next.version);
  assert.throws(
    () => checkVersion({ ...release, target: '' }, git, next),
    /Expected release version/,
  );
  assert.throws(
    () => checkVersion({ ...release, target: '1.0.11' }, git, next),
    /Expected release/,
  );
  assert.throws(() => checkVersion(release, git, pkg), /advance main/);
});

test('unknown revisions and invalid manifests cannot authorize publication', () => {
  const { pkg, next } = versions();
  for (const release of [
    { base, head },
    { base: 'worktree', head, target: next.version },
    { base, head: 'main', target: next.version },
  ]) {
    assert.throws(
      () => checkVersion(release, () => JSON.stringify(pkg)),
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
      checkVersion({ base, head, target: next.version }, ([op]) =>
        op === 'ls-tree' ? 'package.json' : '{',
      ),
    new RegExp('Expected .* at ' + base),
  );
});

test('artifact names bind version, attempt, base, tree and integrity', () => {
  const version = '1.0.2',
    tree = 'c'.repeat(40),
    integrity = integrityOf('inspected');
  const candidate = { version, attempt: 2, base, tree, integrity };
  const name = artifactName(candidate);
  assert.match(
    name,
    /^conventions-2-1\.0\.2-[a-f0-9]{40}-[a-f0-9]{40}-[A-Za-z0-9_-]{86}\.tgz$/u,
  );
  for (const key of Object.keys(candidate))
    assert.throws(() => artifactName({ ...candidate, [key]: undefined }));
  for (const change of [
    { version: '1.0.3' },
    { attempt: 3 },
    { base: tree },
    { tree: base },
    { integrity: integrityOf('other') },
  ])
    assert.notEqual(artifactName({ ...candidate, ...change }), name);
});
