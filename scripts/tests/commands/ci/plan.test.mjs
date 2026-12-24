import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validation } from '../../archive.mjs';
import { artifactName } from '../../../helpers/ci.mjs';
import {
  workflow,
  version,
  tree,
  base,
  integrity,
  pr,
  selected,
  api,
  commit,
  head,
  push,
  prior,
} from './workflow.mjs';

test('a protected main push selects only the successful validation of that merge', (t) => {
  const { invoke } = workflow(t);
  const candidate = { version, tree, base, attempt: 2, integrity };
  const { job, run, artifact, responses } = validation(
    pr,
    candidate,
    selected.digest,
  );
  function plan(options, failure = true) {
    const data = {
      ...responses(options),
      [api + 'commits/' + commit + '/pulls']: options.pulls ?? [pr],
    };
    return invoke('plan', { ...options, data }, failure);
  }
  const old = { ...artifact, name: artifactName({ ...candidate, attempt: 1 }) };
  assert.equal(
    plan({ artifacts: [old, artifact] }, false).output,
    'artifact=' + JSON.stringify(selected),
  );
  plan({ runs: [{ ...run, pull_requests: [] }] }, false);
  for (const key of ['SHA', 'REF', 'REF_PROTECTED', 'REPOSITORY', 'EVENT_NAME'])
    plan({ env: { ['GITHUB_' + key]: 'other' } });
  plan({ env: { GITHUB_REF: 'refs/tags/conventions-v' + version } });
  for (const change of [
    { forced: true },
    { ref: 'refs/heads/dev' },
    { before: undefined },
    { after: base },
    { before: '0'.repeat(40) },
    { before: head },
  ])
    plan({ event: { ...push, ...change } });
  for (const release of [prior, '0.1.0', '1.2']) plan({ release });
  for (const pulls of [[], [pr, pr]]) plan({ pulls });
  const foreign = { full_name: 'other' };
  for (const change of [
    { merged_at: null },
    { merge_commit_sha: base },
    { base: { ...pr.base, ref: 'other' } },
    { base: { ...pr.base, repo: foreign } },
    { head: { sha: head, repo: foreign } },
  ])
    plan({ pulls: [{ ...pr, ...change }] });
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
    plan({ runs: [{ ...run, ...change }] });
  for (const runs of [
    [],
    [run, run],
    [run, { ...run, run_number: 8, conclusion: 'failure' }],
  ])
    plan({ runs });
  for (const jobs of [
    [],
    [job, job],
    [{ ...job, name: 'package' }],
    [{ ...job, completed_at: '2026-11-22' }],
  ])
    plan({ jobs });
  for (const conclusion of ['failure', 'cancelled', 'neutral', 'skipped', null])
    plan({ jobs: [{ ...job, conclusion }] });
  for (const artifacts of [[], [artifact, artifact], [old]])
    plan({ artifacts });
  for (const change of [
    { id: null },
    { expired: true },
    { digest: null },
    { workflow_run: { id: 44, head_sha: head } },
    { workflow_run: { id: 42, head_sha: base } },
    { created_at: '2026-11-22' },
    { name: 'conventions-2-other.tgz' },
  ])
    plan({ artifacts: [{ ...artifact, ...change }] });
  for (const change of [{ base: head }, { tree: head }, { version: '2.0.0' }])
    plan({
      artifacts: [
        { ...artifact, name: artifactName({ ...candidate, ...change }) },
      ],
    });
});
