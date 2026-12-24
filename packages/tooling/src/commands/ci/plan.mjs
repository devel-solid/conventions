import assert from 'node:assert/strict';
import { workflow } from '../../utils/ci.mjs';
import { prArtifact } from '../../utils/preflight.mjs';
import { increases, versionAt } from '../../utils/release.mjs';

export function run() {
  const { env, event, candidate, git, github, output } = workflow();
  const { version, commit } = candidate;
  const base = event.before;
  const repository = env.GITHUB_REPOSITORY;
  assert.equal(repository, 'devel-solid/conventions');
  assert.equal(env.GITHUB_EVENT_NAME, 'push');
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.equal(env.GITHUB_REF_PROTECTED, 'true', 'Expected protected main');
  assert.equal(event.ref, env.GITHUB_REF);
  assert.equal(event.forced, false);
  assert.equal(event.after, commit);
  for (const sha of [base, commit]) {
    assert.match(sha, /^[0-9a-f]{40}$/u);
    assert.ok(!/^0+$/u.test(sha), 'Missing push revision');
  }
  assert.notEqual(base, commit);
  assert.ok(
    increases(versionAt(base, git), version),
    'Release must advance main',
  );
  const pulls = github(`commits/${commit}/pulls`).filter(
    (pr) =>
      pr.merged_at &&
      pr.merge_commit_sha === commit &&
      pr.base?.ref === 'main' &&
      pr.base.repo?.full_name === repository,
  );
  assert.equal(
    pulls.length,
    1,
    'Expected one merged PR for the integrated revision',
  );
  const [pr] = pulls;
  assert.equal(pr.head.repo.full_name, repository);
  git(['merge-base', '--is-ancestor', base, commit]);
  const selected = prArtifact(github, {
    repository,
    number: pr.number,
    base,
    head: pr.head.sha,
    version,
    tree: git(['rev-parse', 'HEAD^{tree}']),
    mergedAt: pr.merged_at,
  });
  output('artifact', JSON.stringify(selected));
  console.log(
    `PR #${pr.number}, run ${selected.runId}, attempt ${selected.attempt}, artifact ${selected.artifactId}`,
  );
}
