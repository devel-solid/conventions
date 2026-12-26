import { artifactName } from './release.mjs';
import { VALIDATION_JOB } from './workflow-labels.mjs';
import { requireCheckout } from './publisher.mjs';
import assert from 'node:assert/strict';
import { checkHooks } from './checkout.mjs';
import { setTimeout as sleep } from 'node:timers/promises';

export function deliveryAccess(io) {
  const info = access(io);
  checkHooks(io.root, io.git);
  const rules = io.github('rules/branches/main');
  const guard = rules.find(
    (r) =>
      r.type === 'required_status_checks' &&
      r.parameters.strict_required_status_checks_policy === true &&
      r.parameters.required_status_checks.some(
        (c) => c.context === VALIDATION_JOB && c.integration_id === 15368,
      ),
  );
  assert.ok(guard, 'Missing strict GitHub Actions validation');
  const ids = new Set([guard.ruleset_id]);
  for (const type of ['pull_request', 'deletion', 'non_fast_forward']) {
    const rule = rules.find((r) => r.type === type);
    assert.ok(rule, 'Missing main rule ' + type);
    ids.add(rule.ruleset_id);
  }
  for (const id of ids) {
    assert.ok(Number.isSafeInteger(id), 'Unknown ruleset');
    const policy = io.github('rulesets/' + id);
    assert.ok(
      policy.enforcement === 'active' && policy.bypass_actors?.length === 0,
      'Inactive or bypassable main rules',
    );
  }
  return info;
}

export async function discover(io, identity, read) {
  const now = io.now ?? Date.now;
  const wait = io.wait ?? sleep;
  const deadline = now() + 120000;
  let state = 'not registered';
  for (let delay = 2000; now() < deadline; delay = Math.min(15000, delay * 2)) {
    try {
      const match = read(deadline - now());
      if (match) return match;
      state = 'not registered';
    } catch (error) {
      if (!error.retryable)
        throw new Error(
          identity +
            ' discovery stopped. Recheck before resuming. ' +
            (error instanceof SyntaxError ? 'Invalid evidence' : error.message),
        );
      state = 'transient read failure';
    }
    const remaining = deadline - now();
    if (remaining > 0) await wait(Math.min(delay, remaining));
  }
  throw new Error(
    identity + ' ' + state + '. Resume discovery for this revision.',
  );
}

export function access(io) {
  const { repo } = io;
  requireCheckout(io);
  io.gh(['auth', 'status', '--active', '--hostname', 'github.com']);
  const info = io.ghJson([
    'repo',
    'view',
    '--json',
    'nameWithOwner,isArchived,viewerPermission,defaultBranchRef',
  ]);
  assert.ok(
    info.nameWithOwner === repo &&
      info.isArchived === false &&
      ['WRITE', 'MAINTAIN', 'ADMIN'].includes(info.viewerPermission),
    'Expected write access to active ' + repo,
  );
  return info;
}

export function assertPullRequest(io, { number, base, head }) {
  assert.ok(
    /^[1-9]\d*$/u.test(number) && io.sha.test(base) && io.sha.test(head),
    'Expected a positive PR number and full base and head SHAs',
  );
}

export function openRequest(io, { number, base, head }, options) {
  const pr = io.ghJson(
    [
      'pr',
      'view',
      number,
      '--json',
      io.prFields + ',isDraft,mergeStateStatus,statusCheckRollup',
    ],
    options,
  );
  assert.ok(
    pr.number === Number(number) &&
      pr.state === 'OPEN' &&
      pr.isCrossRepository === false &&
      pr.baseRefName === 'main' &&
      pr.baseRefOid === base &&
      pr.headRefOid === head,
    'PR closed or revisions changed. Reassess scope.',
  );
  return {
    pr,
    checks: pr.statusCheckRollup.filter((c) => c.name === VALIDATION_JOB),
  };
}

function validation(
  github,
  { repository, number, base, head, tree, mergedAt, check },
  recorded,
) {
  function list(path, key) {
    const response = github(path);
    const items = response[key];
    assert.ok(Array.isArray(items), `Expected ${key} list`);
    assert.equal(items.length, response.total_count, `Incomplete ${key} list`);
    return items;
  }
  function id(value) {
    assert.ok(
      Number.isSafeInteger(value) && value > 0,
      'Expected positive GitHub identifier',
    );
    return value;
  }
  assert.match(head, /^[a-f0-9]{40}$/u);
  const title = `Validate PR ${id(number)}`;
  let run;
  if (recorded) {
    // Only read-only recovery uses a historical attempt from the release tag.
    assert.ok(mergedAt);
    run = github(`actions/runs/${recorded.runId}/attempts/${recorded.attempt}`);
    assert.equal(run.id, recorded.runId);
    assert.equal(run.run_attempt, recorded.attempt);
    assert.equal(run.display_title, title);
  } else {
    const runs = list(
      `actions/workflows/node.yml/runs?event=pull_request&head_sha=${head}&per_page=100`,
      'workflow_runs',
    ).filter((r) => r.display_title === title);
    // Never fall back to a previous success.
    runs.sort((a, b) => b.run_number - a.run_number);
    run = runs[0];
    assert.ok(
      run && id(run.run_number) !== runs[1]?.run_number,
      'Missing or ambiguous PR validation',
    );
  }
  assert.equal(run.repository.full_name, repository);
  assert.equal(run.head_repository.full_name, repository);
  assert.equal(run.path, '.github/workflows/node.yml');
  assert.equal(run.event, 'pull_request');
  assert.equal(run.head_sha, head);
  // GitHub can omit PR associations after a branch is deleted.
  if (run.pull_requests?.length)
    assert.ok(
      run.pull_requests.some(
        (p) =>
          p.number === number && p.head.sha === head && p.base.ref === 'main',
      ),
      'Validation belongs to another PR',
    );
  const runId = id(run.id),
    attempt = id(run.run_attempt);
  const path = `actions/runs/${runId}`;
  const jobs = list(`${path}/attempts/${attempt}/jobs`, 'jobs');
  const [job] = jobs;
  assert.equal(jobs.length, 1, 'Expected one validation job');
  assert.equal(job.name, VALIDATION_JOB);
  for (const item of [run, job]) {
    assert.equal(item.status, 'completed');
    assert.equal(item.conclusion, 'success');
  }
  if (!mergedAt)
    assert.equal(
      check?.split(/[?#]/u, 1)[0],
      `https://github.com/${repository}/${path}/job/${id(job.id)}`,
      'Missing matching validation check',
    );
  else
    assert.ok(
      Date.parse(job.completed_at) <= Date.parse(mergedAt),
      'Validation must finish before merge',
    );
  const identity = { pr: number, base, head, tree, runId, attempt };
  const artifacts = list(`${path}/artifacts?per_page=100`, 'artifacts').filter(
    (item) =>
      item.name.startsWith(`conventions-${attempt}-`) ||
      (recorded && item.id === recorded.artifactId),
  );
  if (recorded && !artifacts.length) return { identity };
  assert.equal(artifacts.length, 1, 'Expected one matching PR artifact');
  const [artifact] = artifacts;
  id(artifact.id);
  assert.equal(typeof artifact.expired, 'boolean');
  assert.equal(artifact.workflow_run.id, runId);
  assert.equal(artifact.workflow_run.head_sha, head);
  if (mergedAt)
    assert.ok(
      Date.parse(artifact.created_at) <= Date.parse(mergedAt),
      'Storage must finish before merge',
    );
  assert.match(artifact.digest, /^sha256:[0-9a-f]{64}$/u);
  return { identity, artifact };
}

export function prArtifact(github, request) {
  const { identity, artifact } = validation(github, request);
  assert.ok(!artifact.expired, 'Expected an unexpired PR artifact.');
  const suffix = artifact.name.match(/-([A-Za-z0-9_-]{86})\.tgz$/u);
  assert.ok(suffix, 'Missing PR integrity');
  const integrity =
    'sha512-' + Buffer.from(suffix[1], 'base64url').toString('base64');
  assert.equal(
    artifact.name,
    artifactName({ ...identity, version: request.version, integrity }),
    'PR version, base or tree differs',
  );
  return {
    ...identity,
    artifactId: artifact.id,
    digest: artifact.digest,
    integrity,
  };
}

function mergedRequest(github, git, { base, commit, version, repository }) {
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
  return {
    repository,
    number: pr.number,
    base,
    head: pr.head.sha,
    version,
    tree: git(['rev-parse', commit + '^{tree}']),
    mergedAt: pr.merged_at,
  };
}

export function mergedArtifact(github, git, release) {
  return prArtifact(github, mergedRequest(github, git, release));
}

export function verifyRecordedArtifact(github, git, release, recorded) {
  const request = mergedRequest(github, git, release);
  const { identity, artifact } = validation(github, request, recorded);
  const { artifactId, digest, integrity, ...source } = recorded;
  assert.deepEqual(identity, source, 'Tag differs from the validated merge');

  // Only the original validation and tag survive artifact expiration.
  // Check any retained metadata without using it to select another archive.
  if (artifact) {
    assert.equal(
      artifact.id,
      artifactId,
      'PR artifact ID differs from the tag',
    );
    assert.equal(
      artifact.digest,
      digest,
      'PR artifact digest differs from the tag',
    );
    assert.equal(
      artifact.name,
      artifactName({ ...identity, version: release.version, integrity }),
      'PR artifact name differs from the tagged release',
    );
  }
}
