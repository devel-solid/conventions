import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  readFileSync,
  readdirSync,
  renameSync,
  lstatSync,
  realpathSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import {
  workflow,
  integrityOf,
  registryState,
  checkTag,
} from '../utils/ci.mjs';
import { increases, requireUnused } from '../utils/release.mjs';
import { validateReleaseEvidence } from '../utils/tags.mjs';
import {
  PUBLISH_JOB,
  REJECTION_STEP,
  UPLOAD_STEP,
} from '../utils/workflow-labels.mjs';

export async function run() {
  const { env, event, candidate, git, github, output, summary } = workflow();
  const { name, version, commit } = candidate;
  const { integrity, ...evidence } = JSON.parse(env.PR_ARTIFACT);
  candidate.evidence = validateReleaseEvidence(evidence);
  const record = JSON.stringify(evidence);
  assert.equal(evidence.base, event.before);
  assert.equal(evidence.tree, git(['rev-parse', 'HEAD^{tree}']));
  const directory = join(env.RUNNER_TEMP, 'pr-release');
  const files = readdirSync(directory);
  assert.equal(files.length, 1, 'Expected a single downloaded PR artifact');
  const file = join(directory, files[0]);
  const stat = lstatSync(file);
  const key = (path) => path.normalize('NFC').toLowerCase();
  assert.ok(
    stat.isFile() &&
      stat.nlink === 1 &&
      key(realpathSync(file)) === key(resolve(file)),
    'Unsafe PR artifact',
  );

  const bytes = readFileSync(file);
  assert.equal(
    'sha256:' + createHash('sha256').update(bytes).digest('hex'),
    evidence.digest,
    'GitHub artifact digest differs',
  );
  assert.equal(integrityOf(bytes), integrity, 'Inspected PR integrity differs');
  const archive = join(directory, `devel-solid-conventions-${version}.tgz`);
  renameSync(file, archive);
  candidate.integrity = integrity;
  output('RELEASE_VERSION', version, env.GITHUB_ENV);
  output('RELEASE_ARCHIVE', archive, env.GITHUB_ENV);
  output('RELEASE_INTEGRITY', integrity, env.GITHUB_ENV);
  output('RELEASE_EVIDENCE', record, env.GITHUB_ENV);

  summary(
    `Verified artifact ${evidence.artifactId} for ${name}@${version} at ${commit}.`,
  );
  const { exists } = checkTag(candidate, git);
  const registry = await registryState();
  const upload = shouldUpload();
  if (upload) ensureTag();
  else assert.ok(exists, 'Cannot verify delivery without a release tag');
  output('upload', upload);
  function ensureTag() {
    const { exists, versions } = checkTag(candidate, git);
    for (const prior of versions)
      if (prior !== version) increases(prior, version);
    if (exists) return;
    const tag = 'conventions-v' + version;
    git([
      '-c',
      'user.name=github-actions[bot]',
      '-c',
      'user.email=41898282+github-actions[bot]@users.noreply.github.com',
      'tag',
      '-a',
      tag,
      commit,
      '-m',
      `Conventions ${version}\n\nIntegrity: ${integrity}\nRelease: ${record}`,
    ]);
    git(['push', 'origin', 'refs/tags/' + tag]);
    assert.ok(
      checkTag(candidate, git).exists,
      'Remote tag creation unconfirmed',
    );
  }
  // A skipped upload or a confirmed rejection is safe to retry. Missing history
  // and interrupted upload steps leave the result unknown, even on a later 404.
  function uploadRuledOut(attempt) {
    const { jobs, total_count } = github(
      `actions/runs/${env.GITHUB_RUN_ID}/attempts/${attempt}/jobs`,
    );
    if (jobs.length !== total_count) return false;
    const publish = jobs.filter((job) => job.name === PUBLISH_JOB);
    if (publish.length !== 1 || publish[0].head_sha !== commit) return false;
    const [{ steps = [], conclusion }] = publish;
    const uploads = steps.filter((step) => step.name === UPLOAD_STEP);
    if (!steps.length) return conclusion === 'skipped';
    const rejected = steps.filter((step) => step.name === REJECTION_STEP);
    if (uploads.length !== 1 || rejected.length !== 1) return false;
    if (uploads[0].conclusion === 'skipped')
      return rejected[0].conclusion === 'skipped';
    return (
      uploads[0].conclusion === 'failure' &&
      rejected[0].conclusion === 'success'
    );
  }

  function shouldUpload() {
    if (Object.hasOwn(registry.versions, version)) return false;
    const attempt = Number(env.GITHUB_RUN_ATTEMPT);
    assert.ok(Number.isSafeInteger(attempt) && attempt > 0);
    if (exists && attempt === 1) return false;
    for (let index = attempt - 1; index > 0; index--)
      if (!uploadRuledOut(index)) return false;
    requireUnused(version, registry, false);
    return true;
  }
}
