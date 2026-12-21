import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  artifactName,
  resolveArtifact,
  verifyDownload,
} from '../../../../.agents/skills/conventions-publish/scripts/artifact.mjs';

const bytes = Buffer.from('inspected tarball');
const integrity =
  'sha512-' + createHash('sha512').update(bytes).digest('base64');
const base = 'a'.repeat(40),
  tree = 'b'.repeat(40),
  head = 'c'.repeat(40);
const version = '1.0.2';
const candidate = { version, base, tree, attempt: 2, integrity };

test('the single-file artifact binds the inspected digest to this revision and attempt', () => {
  const name = artifactName(candidate);
  assert.match(
    name,
    /^conventions-2-1\.0\.2-[a-f0-9]{40}-[a-f0-9]{40}-[A-Za-z0-9_-]{86}\.tgz$/u,
  );
  for (const key of Object.keys(candidate))
    assert.throws(() => artifactName({ ...candidate, [key]: undefined }));
  for (const diff of [
    { version: '1.0.3' },
    { attempt: 3 },
    { base: head },
    { tree: head },
  ])
    assert.notEqual(artifactName({ ...candidate, ...diff }), name);
});

const repository = 'devel-solid/conventions';
const repo = { full_name: repository };
const expected = { repository, version, base, tree };
const pr = {
  number: 32,
  head: { repo, sha: head },
  merged_at: '2026-11-21T04:15:20Z',
};
const run = {
  id: 42,
  display_title: 'Validate PR 32',
  pull_requests: [
    { number: pr.number, head: { sha: head }, base: { ref: 'main' } },
  ],
  path: '.github/workflows/node.yml',
  event: 'pull_request',
  head_sha: head,
  repository: repo,
  head_repository: repo,
  run_number: 7,
  run_attempt: 2,
  status: 'completed',
  conclusion: 'success',
};
const job = {
  name: 'package',
  status: 'completed',
  conclusion: 'success',
  started_at: '2026-11-21T04:11:00Z',
  completed_at: '2026-11-21T04:15:00Z',
};
const gate = { ...job, name: 'Conventions PR validation' };
const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const artifact = {
  id: 99,
  expired: false,
  created_at: '2026-11-21T04:14:50Z',
  digest,
  workflow_run: { id: run.id, head_sha: head },
  name: artifactName(candidate),
};

function select({
  pull = pr,
  revision = expected,
  runs = [run],
  jobs = [job, gate],
  artifacts = [artifact],
} = {}) {
  const responses = {
    [`actions/workflows/node.yml/runs?event=pull_request&head_sha=${head}&per_page=100`]:
      { workflow_runs: runs, total_count: runs.length },
    'actions/runs/42/attempts/2/jobs': { jobs },
    'actions/runs/42/artifacts?per_page=100': {
      artifacts,
      total_count: artifacts.length,
    },
  };
  return resolveArtifact(pull, revision, (key) => responses[key]);
}

test('only the inspected bytes from the selected attempt can reach the tag', () => {
  const old = {
    ...artifact,
    id: 98,
    name: artifactName({ ...candidate, attempt: 1 }),
  };
  const result = select({ artifacts: [old, artifact] });
  assert.deepEqual(result, {
    runId: 42,
    attempt: 2,
    artifactId: 99,
    digest,
    integrity,
  });
  verifyDownload(bytes, result);
  assert.throws(
    () => verifyDownload(Buffer.from('modified'), result),
    /digest/,
  );
  assert.throws(
    () => verifyDownload(bytes, { ...result, integrity: 'other' }),
    /integrity/,
  );
});

test('validation must belong to this merged PR, repository and workflow', () => {
  assert.equal(
    select({ runs: [{ ...run, pull_requests: [] }] }).artifactId,
    artifact.id,
  );
  for (const change of [
    { pull_requests: [{ ...run.pull_requests[0], number: 33 }] },
    { head_sha: base },
    { repository: { full_name: 'other' } },
    { head_repository: { full_name: 'other' } },
    { display_title: 'Validate PR 33' },
    { path: '.github/workflows/publish.yml' },
    { event: 'push' },
  ]) {
    assert.throws(() => select({ runs: [{ ...run, ...change }] }));
  }
  assert.throws(() =>
    select({
      pull: { ...pr, head: { sha: head, repo: { full_name: 'other' } } },
    }),
  );
  for (const runs of [
    [],
    [run, run],
    [run, { ...run, run_number: 8, conclusion: 'failure' }],
    [{ ...run, status: 'queued' }],
  ])
    assert.throws(() => select({ runs }));
});

test('missing, late, cancelled or skipped checks cannot approve an artifact', () => {
  for (const jobs of [
    [job],
    [gate],
    [job, gate, gate],
    [job, { ...gate, completed_at: '2026-11-21T04:16:00Z' }],
  ])
    assert.throws(() => select({ jobs }));
  for (const conclusion of [
    'failure',
    'cancelled',
    'skipped',
    'neutral',
    null,
  ]) {
    assert.throws(() => select({ jobs: [{ ...job, conclusion }, gate] }));
    assert.throws(() => select({ jobs: [job, { ...gate, conclusion }] }));
  }
});

test('missing, ambiguous, expired, mismatched and stale artifacts fail closed', () => {
  for (const artifacts of [[], [artifact, artifact]])
    assert.throws(() => select({ artifacts }));
  for (const changes of [
    { id: null },
    { expired: true },
    { digest: null },
    { workflow_run: { id: 44, head_sha: head } },
    { workflow_run: { id: 42, head_sha: base } },
    { created_at: '2026-11-21T05:16:00Z' },
    { name: 'conventions-2-other.tgz' },
  ]) {
    assert.throws(() => select({ artifacts: [{ ...artifact, ...changes }] }));
  }
  for (const change of [
    { base: head },
    { tree: head },
    { attempt: 1 },
    { version: '2.0.0' },
  ])
    assert.throws(() =>
      select({
        artifacts: [
          { ...artifact, name: artifactName({ ...candidate, ...change }) },
        ],
      }),
    );
});
