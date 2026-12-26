import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  artifactName,
  checkTag,
  integrityOf,
} from '../../../tooling/utils/ci.mjs';
const version = '1.0.2',
  commit = 'a'.repeat(40),
  tree = 'b'.repeat(40),
  integrity = integrityOf('inspected');
test('artifact names bind version, attempt, base, tree and integrity', () => {
  const candidate = { version, attempt: 2, base: commit, tree, integrity };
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
    { tree: commit },
    { integrity: integrityOf('other') },
  ])
    assert.notEqual(artifactName({ ...candidate, ...change }), name);
});
test('a release tag binds the commit, integrity and exact PR evidence once', () => {
  const candidate = { version, commit, integrity };
  for (const key of Object.keys(candidate))
    assert.throws(() => checkTag({ ...candidate, [key]: undefined }, () => ''));
  candidate.evidence = {
    pr: 1,
    base: 'c'.repeat(40),
    head: 'd'.repeat(40),
    tree,
    runId: 2,
    attempt: 1,
    artifactId: 3,
    digest: 'sha256:' + 'a'.repeat(64),
  };
  const release = '\nRelease: ' + JSON.stringify(candidate.evidence);
  const annotation = `object ${commit}\ntype commit\ntag conventions-v${version}\ntagger Bot\n\nIntegrity: ${integrity}${release}`;
  function check(value) {
    return checkTag(candidate, ([cmd]) => {
      if (cmd === 'ls-remote')
        return tree + '\trefs/tags/conventions-v' + version;
      assert.equal(cmd, 'cat-file');
      return value;
    });
  }
  assert.ok(check(annotation).exists);
  for (const value of [
    '',
    annotation.replace(commit, tree),
    annotation.replace(version, '1.0.3'),
    annotation.replace('Integrity:', 'Hash:'),
    annotation.replace(integrity, integrityOf('other')),
    annotation + '\nIntegrity: ' + integrity,
    annotation + release,
    annotation.replace(release, ''),
    annotation.replace(tree, commit),
  ])
    assert.throws(() => check(value));
});
