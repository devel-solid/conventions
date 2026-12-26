import assert from 'node:assert/strict';
import { test } from 'node:test';
import { integrityOf } from '../../../scripts/utils/release.mjs';
import {
  annotationMessage,
  checkTag,
  readReleaseTag,
} from '../../../scripts/utils/tags.mjs';

const version = '1.0.2',
  commit = 'a'.repeat(40),
  tree = 'b'.repeat(40),
  integrity = integrityOf('inspected');

function candidate() {
  const evidence = {
    pr: 1,
    base: 'c'.repeat(40),
    head: 'd'.repeat(40),
    tree,
    runId: 2,
    attempt: 1,
    artifactId: 3,
    digest: 'sha256:' + 'a'.repeat(64),
  };
  return { version, commit, integrity, evidence };
}

const tag = 'conventions-v' + version;
const header = `object ${commit}\ntype commit\ntag ${tag}\ntagger Bot\n\n`;

function checkGit(release, raw) {
  return checkTag(release, ([cmd, type, oid]) => {
    if (cmd === 'ls-remote') return tree + '\trefs/tags/' + tag;
    assert.deepEqual([cmd, type, oid], ['cat-file', 'tag', tree]);
    return raw;
  });
}

function readGitHub(message, options) {
  return readReleaseTag(
    (path) => {
      if (path === 'git/ref/tags/' + tag)
        return { object: { type: 'tag', sha: tree } };
      assert.equal(path, 'git/tags/' + tree);
      return {
        sha: tree,
        tag,
        object: { type: 'commit', sha: commit },
        message,
      };
    },
    commit,
    version,
    options,
  );
}

test('Git and GitHub read the same release annotation and reject conflicting fields', () => {
  const release = candidate();
  const message = annotationMessage(release);
  const record = 'Release: ' + JSON.stringify(release.evidence);
  assert.equal(
    message,
    `Conventions ${version}\n\nIntegrity: ${integrity}\n${record}`,
  );
  assert.ok(checkGit(release, header + message).exists);
  assert.deepEqual(readGitHub(message), {
    tag,
    integrity,
    evidence: release.evidence,
  });
  for (const invalid of [
    message.replace('Integrity:', 'Hash:'),
    message.replace(integrity, 'invalid'),
    message + '\nIntegrity: ' + integrity,
    message + '\n' + record,
    message.replace(record, ''),
    message.replace(record, 'Release: {'),
    message.replace(record, 'Release: {}'),
  ]) {
    assert.throws(() => checkGit(release, header + invalid));
    assert.throws(() => readGitHub(invalid));
  }
});

test('only base verification accepts a historical tag without release evidence', () => {
  const message = 'Integrity: ' + integrity;
  assert.equal(readGitHub(message, { baseOid: tree }).integrity, integrity);
  assert.throws(() => readGitHub(message), /Release/);
  assert.throws(() => readGitHub(message + '\nRelease: {}', { baseOid: tree }));
});

test('tag generation and remote checks require the exact release identity', () => {
  const release = candidate();
  for (const key of ['version', 'integrity', 'evidence'])
    assert.throws(() => annotationMessage({ ...release, [key]: undefined }));
  for (const key of ['version', 'integrity', 'commit'])
    assert.throws(() => checkTag({ ...release, [key]: undefined }, () => ''));
  const raw = header + annotationMessage(release);
  for (const value of [
    '',
    raw.replace(commit, tree),
    raw.replace(version, '1.0.3'),
    raw.replace(integrity, integrityOf('other')),
    raw.replace(tree, commit),
  ])
    assert.throws(() => checkGit(release, value));
});
