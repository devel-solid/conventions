import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recovery } from '../publication.mjs';
import { validation, page } from '../archive.mjs';
import {
  createWorkflowData,
  prior,
  version,
  tree,
  base,
  api,
  commit,
  head,
} from '../ci/workflow.mjs';
import { artifactName } from '../../../scripts/utils/release.mjs';
import {
  discover,
  mergedArtifact,
  verifyRecordedArtifact,
} from '../../../scripts/utils/preflight.mjs';

test('discovery retries transient reads with bounded backoff and a two minute deadline', async () => {
  const waits = [];
  let elapsed = 0;
  const io = {
    now: () => elapsed,
    wait(ms) {
      waits.push(ms);
      elapsed += ms;
    },
  };
  const read = (remaining) => {
    assert.equal(remaining, 120000 - elapsed);
    if (elapsed === 2000) throw Object.assign(Error(), { retryable: true });
  };
  await assert.rejects(discover(io, 'push', read), /Resume discovery/);
  assert.deepEqual(waits.slice(0, 3), [2000, 4000, 8000]);
  assert.equal(Math.max(...waits), 15000);
  assert.equal(elapsed, 120000);
});

test('only the successful validation of the merged PR can supply its artifact', () => {
  const { pr, selected, integrity } = createWorkflowData();
  const release = { base, commit, version, repository: pr.base.repo.full_name };
  const candidate = { version, tree, base, attempt: 2, integrity };
  const { job, run, artifact, responses } = validation(
    pr,
    candidate,
    selected.digest,
  );
  function git(args) {
    const command = args.join(' ');
    if (command === 'merge-base --is-ancestor ' + base + ' ' + commit)
      return '';
    if (command === 'rev-parse ' + commit + '^{tree}') return tree;
    throw new Error('Unexpected git command ' + command);
  }
  function select(options) {
    const data = responses(options);
    function github(path) {
      if (path === 'commits/' + commit + '/pulls') return options.pulls ?? [pr];
      if (!Object.hasOwn(data, api + path))
        throw new Error('Unexpected GitHub request ' + path);
      return data[api + path];
    }
    return mergedArtifact(github, git, release);
  }
  function reject(options) {
    assert.throws(
      () => select(options),
      assert.AssertionError,
      JSON.stringify(options),
    );
  }
  const old = { ...artifact, name: artifactName({ ...candidate, attempt: 1 }) };
  assert.deepEqual(select({ artifacts: [old, artifact] }), selected);
  assert.deepEqual(select({ runs: [{ ...run, pull_requests: [] }] }), selected);
  for (const pulls of [[], [pr, pr]]) reject({ pulls });
  const foreign = { full_name: 'other' };
  for (const change of [
    { merged_at: null },
    { merge_commit_sha: base },
    { base: { ...pr.base, ref: 'other' } },
    { base: { ...pr.base, repo: foreign } },
    { head: { sha: head, repo: foreign } },
  ])
    reject({ pulls: [{ ...pr, ...change }] });
  for (const change of [
    { pull_requests: [{ ...pr, number: 33 }] },
    { head_sha: base },
    { repository: foreign },
    { head_repository: foreign },
    { display_title: 'Validate PR 33' },
    { path: '.github/workflows/publish.yml' },
    { event: 'push' },
    { status: 'queued' },
  ])
    reject({ runs: [{ ...run, ...change }] });
  for (const runs of [
    [],
    [run, run],
    [run, { ...run, run_number: 8, conclusion: 'failure' }],
  ])
    reject({ runs });
  for (const jobs of [
    [],
    [job, job],
    [{ ...job, name: 'package' }],
    [{ ...job, completed_at: '2026-11-22' }],
  ])
    reject({ jobs });
  for (const conclusion of ['failure', 'cancelled', 'neutral', 'skipped', null])
    reject({ jobs: [{ ...job, conclusion }] });
  for (const artifacts of [[], [artifact, artifact], [old]])
    reject({ artifacts });
  for (const change of [
    { id: null },
    { expired: true },
    { digest: null },
    { workflow_run: { id: 44, head_sha: head } },
    { workflow_run: { id: 42, head_sha: base } },
    { created_at: '2026-11-22' },
    { name: 'conventions-2-other.tgz' },
  ])
    reject({ artifacts: [{ ...artifact, ...change }] });
  for (const change of [{ base: head }, { tree: head }, { version: '2.0.0' }])
    reject({
      artifacts: [
        { ...artifact, name: artifactName({ ...candidate, ...change }) },
      ],
    });
});

test('a removed artifact still requires the exact PR, tree and successful pre-merge attempt in the tag', () => {
  const {
    data,
    attempt,
    validationRun,
    validationJob,
    parent,
    record,
    artifact,
    responses,
    published,
  } = recovery();
  const release = {
    base: parent,
    commit: base,
    version: prior,
    repository: validationRun.repository.full_name,
  };
  function check(patch, change) {
    const input = { ...data, ...responses({ artifacts: [] }), ...patch };
    function read(key) {
      if (!Object.hasOwn(input, key)) throw new Error('Unexpected call ' + key);
      return input[key];
    }
    verifyRecordedArtifact(
      (path) => read(api + path),
      (args) => read('git ' + args.join(' ')),
      release,
      {
        ...record,
        integrity: published.dist.integrity,
        ...change,
      },
    );
  }
  check({});
  for (const change of [
    { id: 43 },
    { run_attempt: 3 },
    { conclusion: 'failure' },
    { display_title: 'Validate PR 1' },
    { head_sha: parent },
  ])
    assert.throws(
      () => check({ [attempt]: { ...validationRun, ...change } }),
      assert.AssertionError,
    );
  for (const change of [
    { base },
    { tree: parent },
    { pr: 33 },
    { head: parent },
  ])
    assert.throws(() => check({}, change), /Tag differs/);
  for (const jobs of [[], [{ ...validationJob, completed_at: '2026-11-22' }]])
    assert.throws(
      () => check({ [attempt + '/jobs']: page('jobs', jobs) }),
      assert.AssertionError,
    );
  for (const change of [
    { expired: true, digest: 'sha256:' + '0'.repeat(64) },
    { id: 100 },
    { name: 'other.tgz' },
  ])
    assert.throws(
      () => check(responses({ artifacts: [{ ...artifact, ...change }] })),
      assert.AssertionError,
    );
});
