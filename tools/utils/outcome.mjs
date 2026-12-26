import assert from 'node:assert/strict';
import { checkVersion, PACKAGE_NAME } from './release.mjs';
import { verifyAnnotation, releaseEvidence } from './tags.mjs';
import { access, discover, assertPullRequest } from './preflight.mjs';
import { requirePublication } from './publication.mjs';
import {
  DOWNLOAD_STEP,
  PLAN_JOB,
  PREPARE_STEP,
  PUBLISH_JOB,
  REJECTION_STEP,
  UPLOAD_STEP,
  VERIFY_STEP,
} from './workflow-labels.mjs';

function discoverPush(io, merge) {
  const { runFields } = io;
  return discover(io, 'Main push ' + merge, (timeout) => {
    const runs = io.ghJson(
      [
        'run',
        'list',
        '--workflow',
        'publish.yml',
        '--event',
        'push',
        '--branch',
        'main',
        '--commit',
        merge,
        '--json',
        runFields + ',event,headBranch',
      ],
      { timeout },
    );
    const matches = runs.filter(
      (r) =>
        r.headSha === merge && r.event === 'push' && r.headBranch === 'main',
    );
    assert.ok(matches.length <= 1, 'Ambiguous publication runs');
    const run = matches[0];
    if (run)
      assert.ok(
        Number.isSafeInteger(run.databaseId) &&
          run.databaseId > 0 &&
          Number.isSafeInteger(run.attempt) &&
          run.attempt > 0,
        'Invalid publication run',
      );
    return run;
  });
}

async function followPush(io, merge) {
  const { runFields } = io;
  const expected = await discoverPush(io, merge);
  const id = String(expected.databaseId);
  const context = `Push run ${id} attempt ${expected.attempt} for ${merge}`;
  let run = expected;
  for (let i = 0; i < 2; i++) {
    if (run.status !== 'completed') {
      try {
        io.gh(['run', 'watch', id, '--exit-status', '--compact']);
      } catch {
        /* A disconnected watch and a failed run both require a fresh status. */
      }
    }
    try {
      run = io.ghJson([
        'run',
        'view',
        id,
        '--json',
        runFields + ',jobs,event,headBranch',
      ]);
    } catch {
      throw new Error(context + ' status unknown. Resume observation.');
    }
    assert.ok(
      run.databaseId === expected.databaseId &&
        run.attempt === expected.attempt &&
        run.headSha === merge &&
        run.event === 'push' &&
        run.headBranch === 'main',
      context + ' changed. Reconcile attempts.',
    );
    if (run.status === 'completed') {
      if (
        run.conclusion === 'failure' &&
        run.jobs.some(
          (job) => job.name === PUBLISH_JOB && job.conclusion === 'failure',
        )
      ) {
        const recovery = await requirePublication(merge, io.github, io.git);
        assert.ok(
          recovery?.run === run.databaseId && recovery.attempt === run.attempt,
          'Publication attempt changed during recovery',
        );
        return { ...run, recovery };
      }
      assert.equal(
        run.conclusion,
        'success',
        `${context} ended with ${run.conclusion}. Inspect before retrying.`,
      );
      return run;
    }
  }
  throw new Error(context + ' still pending. Resume observation.');
}

function requireConclusion(items, name, conclusion = 'success') {
  const matches = items.filter((j) => j.name === name);
  assert.ok(
    matches.length === 1 && matches[0].conclusion === conclusion,
    'Expected ' + name + ' ' + conclusion,
  );
  return matches[0];
}

function verifyRelease(io, publish, pr, base, merge, version) {
  for (const step of [DOWNLOAD_STEP, PREPARE_STEP, UPLOAD_STEP])
    requireConclusion(publish.steps, step);
  requireConclusion(publish.steps, REJECTION_STEP, 'skipped');

  const tag = 'conventions-v' + version;
  const { object } = io.github('git/ref/tags/' + tag);
  assert.ok(
    object.type === 'tag' && io.sha.test(object.sha),
    'Expected annotated tag',
  );
  const annotation = io.github('git/tags/' + object.sha);
  const { runId, attempt, artifactId, digest, tree, ...source } =
    releaseEvidence(annotation.message);
  assert.deepEqual(
    source,
    { pr: pr.number, base, head: pr.headRefOid },
    'Tag belongs to another PR or revision',
  );
  assert.equal(
    tree,
    io.git(['rev-parse', merge + '^{tree}']),
    'Release tree differs',
  );
  const validation = io.github(
    'actions/runs/' + runId + '/attempts/' + attempt,
  );
  assert.ok(
    validation.id === runId &&
      validation.run_attempt === attempt &&
      validation.path === '.github/workflows/node.yml' &&
      validation.event === 'pull_request' &&
      validation.display_title === 'Validate PR ' + pr.number &&
      validation.head_sha === pr.headRefOid &&
      validation.status === 'completed' &&
      validation.conclusion === 'success',
    'Mismatched PR validation attempt',
  );

  const metadata = JSON.parse(
    io.pnpm([
      'view',
      PACKAGE_NAME + '@' + version,
      '--json',
      '--registry',
      'https://registry.npmjs.org/',
    ]),
  );
  assert.equal(metadata.name, PACKAGE_NAME);
  assert.equal(metadata.version, version);
  const integrity = metadata.dist?.integrity;
  assert.match(
    integrity,
    /^sha512-[A-Za-z0-9+/]{86}==$/u,
    'Missing npm integrity',
  );
  verifyAnnotation(merge, version, object.sha, integrity, annotation);
  return {
    validation: { run: runId, attempt, url: validation.html_url, tree },
    artifactId,
    digest,
    tag,
    integrity,
  };
}

export async function outcome(io, request) {
  const { sha, prFields } = io;
  assertPullRequest(io, request);
  const { number, base, head, target } = request;
  const info = access(io);
  const pr = io.ghJson(['pr', 'view', number, '--json', prFields]);
  const merge = pr.mergeCommit?.oid;
  assert.ok(
    pr.number === Number(number) &&
      pr.state === 'MERGED' &&
      pr.isCrossRepository === false &&
      pr.baseRefName === 'main' &&
      pr.headRefOid === head &&
      sha.test(merge),
    'Expected matching merged PR',
  );
  io.git(['merge-base', '--is-ancestor', merge, 'refs/remotes/origin/main']);
  assert.equal(
    io.git(['rev-parse', merge + '^1']),
    base,
    'Unexpected pre-merge main',
  );
  checkVersion({ base, head: merge, target }, io.git);
  const run = await followPush(io, merge);
  requireConclusion(run.jobs, PLAN_JOB);
  const publish = requireConclusion(run.jobs, PUBLISH_JOB, run.conclusion);
  requireConclusion(publish.steps, VERIFY_STEP, run.conclusion);
  const release = verifyRelease(io, publish, pr, base, merge, target);
  if (run.recovery) {
    assert.equal(run.recovery.artifactId, release.artifactId);
    assert.equal(run.recovery.integrity, release.integrity);
  }
  return {
    ...release,
    pr: pr.number,
    branch: pr.headRefName,
    defaultBranch: info.defaultBranchRef?.name,
    head,
    base,
    merge,
    version: target,
    run: run.databaseId,
    attempt: run.attempt,
    url: run.url,
    workflowConclusion: run.conclusion,
    npm: run.recovery ? 'reverified' : publish.conclusion,
  };
}
