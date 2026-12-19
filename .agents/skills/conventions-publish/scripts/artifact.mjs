import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { components } from './release.mjs';

export function artifactName({ attempt, version, base, tree, integrity }) {
  components(version);
  assert.ok(Number.isSafeInteger(attempt) && attempt > 0);
  for (const sha of [base, tree]) assert.match(sha, /^[a-f0-9]{40}$/u);
  assert.match(integrity, /^sha512-[A-Za-z0-9+/]{86}==$/u);
  const digest = Buffer.from(integrity.slice(7), 'base64').toString(
    'base64url',
  );
  return `conventions-${attempt}-${version}-${base}-${tree}-${digest}.tgz`;
}

function id(value) {
  assert.ok(
    Number.isSafeInteger(value) && value > 0,
    'Expected positive GitHub identifier',
  );
  return value;
}

function completedBeforeMerge(item, mergedAt) {
  assert.equal(item.status, 'completed');
  assert.equal(item.conclusion, 'success');
  assert.ok(
    Date.parse(item.completed_at) <= Date.parse(mergedAt),
    'Validation must finish before merge',
  );
}

// The REST API identifies a PR run by its head SHA. Its tested merge tree
// can be identical to the integrated tree even when the commit IDs differ.
export function resolveArtifact(pr, expected, github) {
  const { repository, version, tree, base } = expected;
  const head = pr.head.sha;
  assert.match(head, /^[a-f0-9]{40}$/u);
  assert.equal(pr.head.repo.full_name, repository);
  const runs = github(
    `actions/workflows/node.yml/runs?event=pull_request&head_sha=${head}&per_page=100`,
  );
  assert.equal(
    runs.workflow_runs.length,
    runs.total_count,
    'Incomplete validation history',
  );
  const matches = runs.workflow_runs.filter(
    (run) => run.display_title === `Validate PR ${id(pr.number)}`,
  );
  // Never search backwards for a green run after a failed or cancelled one.
  matches.sort((a, b) => b.run_number - a.run_number);
  const run = matches[0];
  assert.ok(
    run && id(run.run_number) !== matches[1]?.run_number,
    'Missing or ambiguous PR validation',
  );
  assert.equal(run.repository.full_name, repository);
  assert.equal(run.head_repository.full_name, repository);
  assert.equal(run.path, '.github/workflows/node.yml');
  assert.equal(run.event, 'pull_request');
  assert.equal(run.head_sha, head);
  // GitHub can omit PR associations after the source branch is deleted.
  if (run.pull_requests?.length) {
    assert.ok(
      run.pull_requests.some(
        (item) =>
          item.number === pr.number &&
          item.head.sha === head &&
          item.base.ref === 'main',
      ),
      'Validation belongs to another PR',
    );
  }
  assert.equal(run.status, 'completed');
  assert.equal(run.conclusion, 'success');
  const runId = id(run.id),
    attempt = id(run.run_attempt);
  const path = `actions/runs/${runId}`;
  const { jobs } = github(`${path}/attempts/${attempt}/jobs`);
  for (const name of ['package', 'Conventions PR validation']) {
    const found = jobs.filter((job) => job.name === name);
    assert.equal(
      found.length,
      1,
      `Expected one ${name} job in attempt ${attempt}`,
    );
    completedBeforeMerge(found[0], pr.merged_at);
  }
  const response = github(`${path}/artifacts?per_page=100`);
  assert.equal(
    response.artifacts.length,
    response.total_count,
    'Incomplete artifact list',
  );
  const artifacts = response.artifacts.filter((item) =>
    item.name.startsWith(`conventions-${attempt}-`),
  );
  assert.equal(artifacts.length, 1, 'Missing or ambiguous release artifact');
  const [artifact] = artifacts;
  assert.equal(artifact.expired, false, 'Release artifact expired');
  assert.equal(artifact.workflow_run.id, runId);
  assert.equal(artifact.workflow_run.head_sha, head);
  assert.ok(
    Date.parse(artifact.created_at) <= Date.parse(pr.merged_at),
    'Artifact created after merge',
  );
  assert.match(artifact.digest, /^sha256:[0-9a-f]{64}$/u);
  const suffix = artifact.name.match(/-([A-Za-z0-9_-]{86})\.tgz$/u);
  assert.ok(suffix, 'Missing PR integrity');
  const integrity =
    'sha512-' + Buffer.from(suffix[1], 'base64url').toString('base64');
  assert.equal(
    artifact.name,
    artifactName({ attempt, version, base, tree, integrity }),
    'PR version, base or tree differs',
  );
  return {
    runId,
    attempt,
    artifactId: id(artifact.id),
    digest: artifact.digest,
    integrity,
  };
}

export function verifyDownload(bytes, { digest, integrity }) {
  assert.equal(
    'sha256:' + createHash('sha256').update(bytes).digest('hex'),
    digest,
    'GitHub artifact digest differs',
  );
  assert.equal(
    'sha512-' + createHash('sha512').update(bytes).digest('base64'),
    integrity,
    'Inspected PR integrity differs',
  );
}
