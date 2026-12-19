import assert from 'node:assert/strict';
import { components, increases } from './release.mjs';

function remoteTags(git) {
  const refs = git([
    'ls-remote',
    '--refs',
    '--tags',
    'origin',
    'refs/tags/conventions-v*',
  ]).trim();
  const tags = new Map();
  if (refs)
    for (const line of refs.split('\n')) {
      const match = /^([a-f0-9]{40})\s+refs\/tags\/conventions-v(.+)$/u.exec(
        line,
      );
      assert.ok(match, 'Invalid remote tag listing');
      tags.set(match[2], match[1]);
    }
  return tags;
}

export function checkTag({ version, commit, integrity }, git) {
  components(version);
  assert.match(commit, /^[a-f0-9]{40}$/u);
  assert.match(integrity, /^sha512-[A-Za-z0-9+/]{86}==$/u);
  const tags = remoteTags(git);
  const oid = tags.get(version);
  if (oid) {
    // Read the actual advertised tag object, independent of local ref names.
    const annotation = git(['cat-file', 'tag', oid]);
    assert.ok(
      annotation.startsWith(
        `object ${commit}\ntype commit\ntag conventions-v${version}\n`,
      ),
      'Release tag must identify this exact commit and version',
    );
    const lines = annotation
      .split('\n')
      .filter((line) => line.startsWith('Integrity:'));
    assert.deepEqual(
      lines,
      ['Integrity: ' + integrity],
      'Expected exactly one matching Integrity line',
    );
  }
  return { exists: Boolean(oid), versions: [...tags.keys()] };
}

export function ensureTag(candidate, git) {
  const { version, commit, integrity } = candidate;
  const { exists, versions } = checkTag(candidate, git);
  for (const prior of versions)
    if (prior !== version) increases(prior, version);
  if (exists) return;
  const tag = 'conventions-v' + version;
  git([
    '-c',
    'user.name=github-actions[bot]',
    '-c',
    'user.email=41898282+github-actions[bot]@users.noreply.github.com',
    'tag',
    '-a',
    tag,
    commit,
    '-m',
    `Conventions ${version}\n\nIntegrity: ${integrity}`,
  ]);
  git(['push', 'origin', 'refs/tags/' + tag]);
  assert.ok(checkTag(candidate, git).exists, 'Remote tag creation unconfirmed');
}
