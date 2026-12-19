import assert from 'node:assert/strict';

export function verifyTag(pkg, env, git) {
  assert.equal(env.GITHUB_REPOSITORY, 'devel-solid/conventions');
  assert.equal(env.GITHUB_EVENT_NAME, 'push');
  assert.equal(env.GITHUB_REF_TYPE, 'tag');
  assert.equal(pkg.name, '@devel-solid/conventions');
  assert.match(pkg.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u);
  assert.equal(env.RELEASE_TAG, 'conventions-v' + pkg.version);
  const tag = 'refs/tags/' + env.RELEASE_TAG;
  assert.equal(
    git(['cat-file', '-t', tag]).trim(),
    'tag',
    'Release tag must be annotated',
  );
  assert.equal(
    git(['rev-parse', tag + '^{commit}']).trim(),
    env.GITHUB_SHA,
    'Release tag must identify this exact commit',
  );
  const lines = git(['for-each-ref', '--format=%(contents)', tag])
    .split('\n')
    .filter((line) => line.startsWith('Integrity:'));
  assert.equal(lines.length, 1, 'Expected one Integrity line');
  assert.match(lines[0], /^Integrity: sha512-[A-Za-z0-9+/]{86}==$/u);
  return {
    version: pkg.version,
    integrity: lines[0].slice('Integrity: '.length),
  };
}
