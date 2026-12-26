import { readArgs } from '../utils/arguments.mjs';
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
import { workflow } from '../utils/ci.mjs';
import { registryState } from '../utils/registry.mjs';
import { increases, integrityOf, requireUnused } from '../utils/release.mjs';
import {
  annotationMessage,
  checkTag,
  releaseTag,
  validateReleaseEvidence,
} from '../utils/tags.mjs';
import { publicationEvidence } from '../utils/publication.mjs';

readArgs();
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
  const tag = releaseTag(version);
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
    annotationMessage(candidate),
  ]);
  git(['push', 'origin', 'refs/tags/' + tag]);
  assert.ok(checkTag(candidate, git).exists, 'Remote tag creation unconfirmed');
}
// A skipped upload or a confirmed rejection is safe to retry. Missing history
// and interrupted upload steps leave the result unknown, even on a later 404.
function uploadRuledOut(attempt) {
  const { jobs, total_count } = github(
    `actions/runs/${env.GITHUB_RUN_ID}/attempts/${attempt}/jobs`,
  );
  if (jobs?.length !== total_count) return false;
  const evidence = publicationEvidence(jobs, commit);
  if (!evidence) return false;
  const { publish, download, prepare, upload, rejection, verify } = evidence;
  if (verify.conclusion !== 'skipped') return false;
  if (upload.conclusion === 'skipped')
    return (
      ['failure', 'cancelled'].includes(publish.conclusion) &&
      rejection.conclusion === 'skipped'
    );
  return (
    publish.conclusion === 'failure' &&
    download.conclusion === 'success' &&
    prepare.conclusion === 'success' &&
    upload.conclusion === 'failure' &&
    rejection.conclusion === 'success'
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
