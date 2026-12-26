import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { verifyRecordedArtifact } from './preflight.mjs';
import {
  packageAt,
  increases,
  requireUnused,
  validateIntegrity,
  versionAt,
} from './release.mjs';
import { registrySummary, verifyRegistryPackage } from './registry.mjs';
import { readReleaseTag, remoteTags } from './tags.mjs';
import {
  DOWNLOAD_STEP,
  PLAN_JOB,
  PREPARE_STEP,
  PUBLISH_JOB,
  REJECTION_STEP,
  UPLOAD_STEP,
  VERIFY_STEP,
} from './workflow-labels.mjs';

// REST jobs carry their own SHA. The CLI binds the entire job list to the
// verified run and attempt instead. Both must describe the same workflow.
export function publicationEvidence(jobs, commit) {
  if (
    !Array.isArray(jobs) ||
    jobs.length !== 2 ||
    !jobs.every(
      (job) =>
        job?.status === 'completed' &&
        (commit === undefined || job.head_sha === commit),
    )
  )
    return;
  const plan = jobs.find((job) => job.name === PLAN_JOB);
  const publish = jobs.find((job) => job.name === PUBLISH_JOB);
  if (plan?.conclusion !== 'success' || !Array.isArray(publish?.steps)) return;

  const names = [
    DOWNLOAD_STEP,
    PREPARE_STEP,
    UPLOAD_STEP,
    REJECTION_STEP,
    VERIFY_STEP,
  ];
  const steps = publish.steps.filter((step) => names.includes(step?.name));
  if (
    steps.length !== names.length ||
    !steps.every(
      (step, index) =>
        step.name === names[index] &&
        step.status === 'completed' &&
        ['success', 'failure', 'skipped', 'cancelled'].includes(
          step.conclusion,
        ),
    )
  )
    return;
  const [download, prepare, upload, rejection, verify] = steps;
  return { publish, download, prepare, upload, rejection, verify };
}

export function requirePublicationResult(jobs, conclusion, commit) {
  const evidence = publicationEvidence(jobs, commit);
  assert.ok(
    evidence,
    'Incomplete or ambiguous publication evidence. Resume delivery first.',
  );
  const { publish, rejection, verify } = evidence;
  assert.ok(
    ['success', 'failure'].includes(conclusion) &&
      publish.conclusion === conclusion &&
      verify.conclusion === conclusion &&
      rejection.conclusion === 'skipped' &&
      publish.steps.every(
        (step) =>
          step.status === 'completed' &&
          (step === verify ||
            step === rejection ||
            step.conclusion === 'success'),
      ),
    'Unexpected publication result. Resume delivery first.',
  );
}

// The tag exists before upload. Check the exact push attempt before reading npm.
export async function requirePublication(base, github, git, request) {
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
  assert.equal(
    jobs.length,
    total_count,
    'Incomplete job history. Resume delivery first.',
  );
  requirePublicationResult(jobs, run.conclusion, base);
  if (run.conclusion === 'success') return;

  // Only the final read-only verification may be repeated.
  const pkg = packageAt(base, git);
  const { version } = pkg;
  const { integrity, evidence } = readReleaseTag(github, base, version);
  verifyRecordedArtifact(
    github,
    git,
    {
      repository: 'devel-solid/conventions',
      version,
      commit: base,
      base: git(['rev-parse', base + '^1']),
    },
    { ...evidence, integrity },
  );
  const bytes = await verifyRegistryPackage(pkg, integrity, request);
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

export function verifyBase(base, main, oid, latest, integrity, github) {
  assert.equal(
    main,
    latest,
    'Main and npm latest differ. Reconcile the pending release first.',
  );
  validateIntegrity(integrity);
  assert.match(
    oid,
    /^[0-9a-f]{40}$/u,
    'Missing remote release tag. Reconcile delivery.',
  );
  const annotation = readReleaseTag(github, base, main, { baseOid: oid });
  assert.equal(annotation.integrity, integrity, 'Tag and npm integrity differ');
  return { commit: base, tag: annotation.tag, integrity };
}

export async function releaseState(io, base) {
  const { git, github } = io;
  assert.equal(
    git(['rev-parse', '--is-shallow-repository']),
    'false',
    'Refresh incomplete history',
  );

  const tags = remoteTags(git, base);
  const main = versionAt(base, git);
  const recovery = await requirePublication(base, github, git);
  const { data, latest, integrity } = registrySummary(io.pnpm);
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
