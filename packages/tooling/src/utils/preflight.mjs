import { artifactName } from './ci.mjs';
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

export function pullRequest(args, io, withVersion = true) {
  const [number, base, head, target] = args;
  assert.ok(
    args.length === (withVersion ? 4 : 3) &&
      /^[1-9]\d*$/u.test(number) &&
      io.sha.test(base) &&
      io.sha.test(head),
    'Expected PR BASE HEAD' + (withVersion ? ' VERSION' : ''),
  );
  return { number, base, head, target };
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

export function prArtifact(
  github,
  { repository, number, base, head, version, tree, mergedAt, check },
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
  const runs = list(
    `actions/workflows/node.yml/runs?event=pull_request&head_sha=${head}&per_page=100`,
    'workflow_runs',
  ).filter((r) => r.display_title === title);
  // Never fall back to a previous success.
  const [run, previous] = runs.sort((a, b) => b.run_number - a.run_number);
  assert.ok(
    run && id(run.run_number) !== previous?.run_number,
    'Missing or ambiguous PR validation',
  );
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
  const artifacts = list(`${path}/artifacts?per_page=100`, 'artifacts').filter(
    (item) => item.name.startsWith(`conventions-${attempt}-`),
  );
  const [artifact] = artifacts;
  if (artifacts.length !== 1 || artifact.expired !== false)
    throw new Error(
      'Require one unexpired artifact. Refresh validation before merge.',
    );
  assert.equal(artifact.workflow_run.id, runId);
  assert.equal(artifact.workflow_run.head_sha, head);
  if (mergedAt)
    for (const date of [job.completed_at, artifact.created_at])
      assert.ok(
        Date.parse(date) <= Date.parse(mergedAt),
        'Validation and storage must finish before merge',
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
    pr: number,
    base,
    head,
    tree,
    runId,
    attempt,
    artifactId: id(artifact.id),
    digest: artifact.digest,
    integrity,
  };
}

export function mergedArtifact(
  github,
  git,
  { base, commit, version, repository },
) {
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
  return prArtifact(github, {
    repository,
    number: pr.number,
    base,
    head: pr.head.sha,
    version,
    tree: git(['rev-parse', commit + '^{tree}']),
    mergedAt: pr.merged_at,
  });
}
