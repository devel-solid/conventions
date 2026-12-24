import assert from 'node:assert/strict';

export function remoteTags(git, base) {
  const refs = git([
    'ls-remote',
    '--refs',
    ...(base ? ['origin', 'refs/heads/main'] : ['--tags', 'origin']),
    'refs/tags/conventions-v*',
  ]).trim();
  const tags = new Map();
  let main;
  if (refs)
    for (const line of refs.split('\n')) {
      const match =
        /^([a-f0-9]{40})\s+refs\/(?:heads\/main|tags\/conventions-v(.+))$/u.exec(
          line,
        );
      assert.ok(match && (base || match[2]), 'Invalid remote release ref');
      if (match[2]) tags.set(match[2], match[1]);
      else main = match[1];
    }
  if (base)
    assert.equal(main, base, 'Main moved. Refresh history and reassess scope.');
  return tags;
}

export function verifyAnnotation(base, main, oid, integrity, tag) {
  assert.ok(
    tag.sha === oid &&
      tag.tag === 'conventions-v' + main &&
      tag.object?.type === 'commit' &&
      tag.object.sha === base,
    `Expected annotated release tag for ${main} at ${base}`,
  );
  assert.deepEqual(
    tag.message.split('\n').filter((line) => line.startsWith('Integrity:')),
    ['Integrity: ' + integrity],
    'Tag and npm integrity differ',
  );
  return { commit: base, tag: tag.tag, integrity };
}

export function releaseEvidence(message) {
  const lines = message
    .split('\n')
    .filter((line) => line.startsWith('Release:'));
  assert.equal(lines.length, 1, 'Expected one Release record on the tag');
  return validateReleaseEvidence(JSON.parse(lines[0].slice('Release:'.length)));
}

export function validateReleaseEvidence(data) {
  for (const key of ['pr', 'runId', 'attempt', 'artifactId'])
    assert.ok(
      Number.isSafeInteger(data[key]) && data[key] > 0,
      'Invalid release ' + key,
    );
  for (const key of ['base', 'head', 'tree'])
    assert.match(data[key], /^[a-f0-9]{40}$/u, 'Invalid release ' + key);
  assert.match(
    data.digest,
    /^sha256:[0-9a-f]{64}$/u,
    'Invalid artifact digest',
  );
  assert.equal(Object.keys(data).length, 8, 'Unexpected release fields');
  return data;
}
