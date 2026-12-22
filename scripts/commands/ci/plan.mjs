import assert from 'node:assert/strict';
import { workflow, artifactName } from '../../helpers/ci.mjs';
import { increases, versionAt } from '../../helpers/release.mjs';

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
const pulls = github(`commits/${commit}/pulls`);
const pr = one(
  pulls,
  'merged PR for the integrated revision',
  (pr) =>
    pr.merged_at &&
    pr.merge_commit_sha === commit &&
    pr.base?.ref === 'main' &&
    pr.base.repo?.full_name === repository,
);

git(['merge-base', '--is-ancestor', base, commit]);
const tree = git(['rev-parse', 'HEAD^{tree}']);

function one(items, label, matches) {
  const found = items.filter(matches);
  assert.equal(found.length, 1, `Expected one ${label}`);
  return found[0];
}

function list(path, key) {
  const response = github(path);
  const items = response[key];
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

// The REST API identifies a PR run by its head SHA. Its tested merge tree
// can be identical to the integrated tree even when the commit IDs differ.
const head = pr.head.sha;
assert.match(head, /^[a-f0-9]{40}$/u);
assert.equal(pr.head.repo.full_name, repository);
const runs = list(
  `actions/workflows/node.yml/runs?event=pull_request&head_sha=${head}&per_page=100`,
  'workflow_runs',
);
const title = `Validate PR ${id(pr.number)}`;
const matches = runs.filter((run) => run.display_title === title);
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
const jobs = list(`${path}/attempts/${attempt}/jobs`, 'jobs');
for (const name of ['package', 'Conventions PR validation']) {
  const job = one(
    jobs,
    `${name} job in attempt ${attempt}`,
    (job) => job.name === name,
  );
  assert.equal(job.status, 'completed');
  assert.equal(job.conclusion, 'success');
  assert.ok(
    Date.parse(job.completed_at) <= Date.parse(pr.merged_at),
    'Validation must finish before merge',
  );
}
const artifacts = list(`${path}/artifacts?per_page=100`, 'artifacts');
const artifact = one(artifacts, 'release artifact', (item) =>
  item.name.startsWith(`conventions-${attempt}-`),
);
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
const selected = {
  pr: pr.number,
  base,
  head,
  tree,
  runId,
  attempt,
  artifactId: id(artifact.id),
  digest: artifact.digest,
  integrity,
};
output('artifact', JSON.stringify(selected));
console.log(
  `PR #${pr.number}, run ${runId}, attempt ${attempt}, artifact ${selected.artifactId}`,
);
