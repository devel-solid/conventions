import assert from 'node:assert/strict';
import { PACKAGE_NAME } from '../../../../src/product.mjs';
import { increases } from '../../../../scripts/package-version.mjs';
export { components, increases } from '../../../../scripts/package-version.mjs';

export function requireUnused(version, registry, tagged) {
  assert.equal(registry.name, PACKAGE_NAME);
  assert.ok(
    registry.versions && Object.keys(registry.versions).length,
    'Missing registry versions',
  );
  assert.ok(
    !tagged && !Object.hasOwn(registry.versions, version),
    `Occupied release: ${version}`,
  );
  assert.ok(
    increases(registry['dist-tags']?.latest, version),
    'Candidate must advance latest',
  );
}

export function planPush(env, event, versionAt, mergedPulls) {
  assert.equal(env.GITHUB_REPOSITORY, 'devel-solid/conventions');
  assert.equal(env.GITHUB_EVENT_NAME, 'push');
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.equal(env.GITHUB_REF_PROTECTED, 'true', 'Expected protected main');
  assert.equal(event.ref, env.GITHUB_REF);
  assert.equal(event.forced, false);
  assert.equal(event.after, env.GITHUB_SHA);
  for (const sha of [event.before, event.after]) {
    assert.match(sha, /^[0-9a-f]{40}$/u);
    assert.ok(!/^0+$/u.test(sha), 'Missing push revision');
  }
  assert.notEqual(event.before, event.after);
  const version = versionAt(event.after);
  if (!increases(versionAt(event.before), version)) return false;
  const pulls = mergedPulls(event.after);
  const merged = pulls.filter(
    (pr) =>
      pr.merged_at &&
      pr.merge_commit_sha === event.after &&
      pr.base?.ref === 'main' &&
      pr.base.repo?.full_name === env.GITHUB_REPOSITORY,
  );
  assert.equal(
    merged.length,
    1,
    'Expected one merged PR for the integrated revision',
  );
  return merged[0];
}
