import assert from 'node:assert/strict';
import { components, validateIntegrity } from './release.mjs';

export function releaseTag(version) {
  components(version);
  return 'conventions-v' + version;
}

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

export function annotationMessage({ version, integrity, evidence }) {
  components(version);
  validateIntegrity(integrity);
  const record = JSON.stringify(validateReleaseEvidence(evidence));
  return `Conventions ${version}\n\nIntegrity: ${integrity}\nRelease: ${record}`;
}

function parseAnnotation(message, requireEvidence = true) {
  const lines = message.split('\n');
  const releases = lines.filter((line) => line.startsWith('Release:'));
  // Historical base tags may predate the PR evidence record.
  let evidence;
  if (requireEvidence || releases.length) {
    assert.equal(releases.length, 1, 'Expected one Release record on the tag');
    evidence = validateReleaseEvidence(
      JSON.parse(releases[0].slice('Release:'.length)),
    );
  }
  const hashes = lines.filter((line) => line.startsWith('Integrity:'));
  assert.equal(hashes.length, 1, 'Expected one integrity record on the tag');
  assert.ok(hashes[0].startsWith('Integrity: '), 'Invalid tag integrity');
  const integrity = hashes[0].slice('Integrity: '.length);
  validateIntegrity(integrity);
  return { integrity, evidence };
}

export function readReleaseTag(github, commit, version, { baseOid } = {}) {
  const tag = releaseTag(version);
  let oid = baseOid;
  if (oid === undefined) {
    const { object } = github('git/ref/tags/' + tag);
    assert.equal(object.type, 'tag', 'Expected annotated tag');
    oid = object.sha;
  }
  assert.match(oid, /^[0-9a-f]{40}$/u, 'Invalid annotated tag object');
  const annotation = github('git/tags/' + oid);
  assert.ok(
    annotation.sha === oid &&
      annotation.tag === tag &&
      annotation.object?.type === 'commit' &&
      annotation.object.sha === commit,
    `Expected annotated release tag for ${version} at ${commit}`,
  );
  return { tag, ...parseAnnotation(annotation.message, baseOid === undefined) };
}

export function checkTag({ version, commit, integrity, evidence }, git) {
  const tag = releaseTag(version);
  assert.match(commit, /^[a-f0-9]{40}$/u);
  validateIntegrity(integrity);
  const tags = remoteTags(git);
  const oid = tags.get(version);
  if (oid) {
    // Read the advertised object, independent of local ref names.
    const raw = git(['cat-file', 'tag', oid]);
    const separator = raw.indexOf('\n\n');
    assert.ok(
      separator !== -1 &&
        raw.startsWith(`object ${commit}\ntype commit\ntag ${tag}\n`),
      'Release tag must identify this exact commit and version',
    );
    const annotation = parseAnnotation(raw.slice(separator + 2));
    assert.equal(
      annotation.integrity,
      integrity,
      'Release tag integrity differs',
    );
    assert.deepEqual(
      annotation.evidence,
      evidence,
      'Release tag differs from the validated PR artifact',
    );
  }
  return { exists: Boolean(oid), versions: [...tags.keys()] };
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
