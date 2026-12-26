import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mergedArtifact } from './preflight.mjs';
import {
  packageAt,
  increases,
  requireUnused,
  verifyBase,
  versionAt,
} from './release.mjs';
import { verifyRegistryPackage } from './ci.mjs';
import { releaseEvidence, remoteTags, verifyAnnotation } from './tags.mjs';
import {
  DOWNLOAD_STEP,
  PLAN_JOB,
  PREPARE_STEP,
  PUBLISH_JOB,
  REJECTION_STEP,
  UPLOAD_STEP,
  VERIFY_STEP,
} from './workflow-labels.mjs';

// The tag exists before upload. Check the exact push attempt before reading npm.
export async function requirePublication(base, github, git) {
  assert.match(base, /^[0-9a-f]{40}$/u);
  const runs = github(
    `actions/workflows/publish.yml/runs?branch=main&event=push&head_sha=${base}`,
  );
  const [run] = runs.workflow_runs;
  assert.ok(
    runs.total_count === 1 &&
      runs.workflow_runs.length === 1 &&
      run.path === '.github/workflows/publish.yml' &&
      run.event === 'push' &&
      run.head_branch === 'main' &&
      run.head_sha === base &&
      run.status === 'completed' &&
      ['success', 'failure'].includes(run.conclusion) &&
      Number.isSafeInteger(run.id) &&
      run.id > 0 &&
      Number.isSafeInteger(run.run_attempt) &&
      run.run_attempt > 0,
    `Expected one completed publication workflow for main at ${base}. Resume delivery first.`,
  );
  const { jobs, total_count } = github(
    `actions/runs/${run.id}/attempts/${run.run_attempt}/jobs`,
  );
  const publish = jobs.filter((job) => job.name === PUBLISH_JOB);
  assert.ok(
    jobs.length === total_count &&
      publish.length === 1 &&
      publish[0].head_sha === base &&
      publish[0].status === 'completed' &&
      publish[0].conclusion === run.conclusion,
    `Inconsistent npm publication for main at ${base}. Resume delivery first.`,
  );
  if (run.conclusion === 'success') return;

  // Only the final read-only verification may be repeated. Never infer
  // acceptance from an upload step, a tag or registry metadata alone.
  const plan = jobs.filter((job) => job.name === PLAN_JOB);
  assert.ok(
    jobs.length === 2 &&
      plan.length === 1 &&
      plan[0].head_sha === base &&
      plan[0].status === 'completed' &&
      plan[0].conclusion === 'success',
    'Incomplete release plan. Resume delivery first.',
  );
  const { steps } = publish[0];
  const required = [
    [DOWNLOAD_STEP, 'success'],
    [PREPARE_STEP, 'success'],
    [UPLOAD_STEP, 'success'],
    [REJECTION_STEP, 'skipped'],
    [VERIFY_STEP, 'failure'],
  ];
  assert.deepEqual(
    steps
      .filter((step) => required.some(([name]) => name === step.name))
      .map((step) => [step.name, step.conclusion]),
    required,
    'Unexpected publication steps. Resume delivery first.',
  );
  assert.ok(
    steps.every(
      (step) =>
        step.status === 'completed' &&
        (step.name === VERIFY_STEP ||
          step.name === REJECTION_STEP ||
          step.conclusion === 'success'),
    ),
    'Only the final verification may fail. Resume delivery first.',
  );

  const pkg = packageAt(base, git);
  const { version } = pkg;
  const { integrity, ...evidence } = mergedArtifact(github, git, {
    repository: 'devel-solid/conventions',
    version,
    commit: base,
    base: git(['rev-parse', base + '^1']),
  });
  const { object } = github('git/ref/tags/conventions-v' + version);
  assert.equal(object.type, 'tag');
  assert.match(object.sha, /^[0-9a-f]{40}$/u);
  const tag = github('git/tags/' + object.sha);
  verifyAnnotation(base, version, object.sha, integrity, tag);
  assert.deepEqual(
    releaseEvidence(tag.message),
    evidence,
    'Tag differs from approved artifact',
  );
  const bytes = await verifyRegistryPackage(pkg, integrity);
  assert.equal(
    'sha256:' + createHash('sha256').update(bytes).digest('hex'),
    evidence.digest,
    'Downloaded package differs from GitHub artifact',
  );
  return {
    run: run.id,
    attempt: run.run_attempt,
    artifactId: evidence.artifactId,
    integrity,
  };
}

export async function releaseState(io, base, name) {
  const { git, github } = io;
  assert.equal(
    git(['rev-parse', '--is-shallow-repository']),
    'false',
    'Refresh incomplete history',
  );

  const tags = remoteTags(git, base);
  const main = versionAt(base, git);
  const recovery = await requirePublication(base, github, git);
  const data = JSON.parse(
    io.pnpm([
      'view',
      name,
      'name',
      'version',
      'versions',
      'dist-tags',
      'dist.integrity',
      '--json',
      '--registry',
      'https://registry.npmjs.org/',
    ]),
  );
  const latest = data['dist-tags']?.latest;
  const integrity = data['dist.integrity'] ?? data.dist?.integrity;
  assert.ok(
    data.name === name &&
      data.version === latest &&
      Array.isArray(data.versions) &&
      data.versions.includes(latest),
    'Incomplete npm release metadata',
  );
  const release = verifyBase(
    base,
    main,
    tags.get(main),
    latest,
    integrity,
    github,
  );
  return { main, tags, recovery, data, latest, release };
}

export function requireAvailable(main, data, tags, version) {
  assert.ok(increases(main, version), 'Candidate must advance main');
  requireUnused(version, data, tags.has(version));
  for (const prior of tags.keys()) increases(prior, version);
}
