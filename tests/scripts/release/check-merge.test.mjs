import { createVersionState } from './version-state.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  publisher,
  base,
  head,
  repo,
  createRelease,
} from './release-fixtures.mjs';
import { branchRules, createPreflight } from './preflight.mjs';

test('read each endpoint once per phase, recheck strict protection and require exact eligible revision and attempt', (t) => {
  const release = createRelease();
  const { rules, pr, job, run, artifact, evidence, responses } =
    createPreflight();
  const { invoke } = publisher(t);
  const { state, data } = createVersionState('1.0.0');
  Object.assign(responses, state, { 'gh pr checks': '' });
  const merge = (patch = {}, error, args = release) =>
    invoke('release:check-merge', args, { ...responses, ...patch }, error);
  const ready = merge();
  assert.equal(ready.result.run.attempt, 1);
  assert.equal(ready.result.version.after, release[3]);
  const requests = ready.calls.filter((c) => c.startsWith('gh'));
  const wait = ready.calls.indexOf('gh pr checks 4 --required --watch');
  const refresh = ready.calls.findIndex((c) => c.startsWith('pnpm view'));
  assert.ok(
    wait > 0 && refresh > wait && ready.calls.indexOf(branchRules) > refresh,
  );
  const afterWait = ready.calls
    .slice(wait + 1)
    .filter((c) => c.startsWith('gh'));
  assert.equal(new Set(afterWait).size, afterWait.length);
  merge(
    { 'pnpm view': { ...data, versions: [...data.versions, release[3]] } },
    /Occupied/,
  );
  merge(
    { 'gh pr view': { queue: [pr, { ...pr, headRefOid: base }] } },
    /revisions/,
  );
  assert.ok(requests.includes(branchRules));
  merge(
    { 'gh api': { enforcement: 'active', bypass_actors: [{}] } },
    /bypassable/,
  );
  merge(
    { [branchRules]: rules.map((r) => ({ ...r, parameters: {} })) },
    /strict/,
  );
  for (const patch of [
    { number: 5 },
    { baseRefOid: head },
    { headRefOid: base },
    { mergeStateStatus: 'BLOCKED' },
    { state: 'CLOSED' },
  ])
    merge({ 'gh pr view': { ...pr, ...patch } }, /revisions|checks/);
  assert.equal(ready.result.artifactId, artifact.id);
  merge(evidence({ jobs: [{ ...job, id: 4 }] }), /matching/);
  merge(
    evidence({ runs: [run, { ...run, run_number: 8, conclusion: 'failure' }] }),
    /failure/,
  );
  merge({ 'git merge-base --is-ancestor': null }, /failed/);
  for (const artifacts of [
    [],
    [artifact, artifact],
    [{ ...artifact, expired: true }],
    [{ ...artifact, name: artifact.name.replace('-1-', '-2-') }],
  ])
    merge(evidence({ artifacts }), /artifact/);
  const partial = evidence();
  Object.values(partial).find((item) => item.artifacts).total_count++;
  merge(partial, /Incomplete/);
  merge({}, /positive PR number/, release.with(0, '0'));
  merge({}, /Expected release/, [...release.slice(0, -1), '1.2.0']);
  merge({ 'git show': { name: '@' + repo, version: '1.0.0' } }, /advance main/);
});

test('watch waits for registration and stops on a conflicting, failed or missing check', (t) => {
  const release = createRelease();
  const { pr, check, responses } = createPreflight();
  const { invoke } = publisher(t);
  const watch = (value, error, status = '') =>
    invoke(
      'release:check-merge',
      release,
      {
        ...responses,
        ...createVersionState('1.0.0').state,
        'gh pr view': value,
        'gh pr checks': status,
      },
      error,
    ).calls;
  const pending = { ...pr, statusCheckRollup: [] };
  const calls = watch({ queue: [pending, pr, pr] });
  assert.ok(calls.includes('gh pr checks 4 --required --watch'));
  assert.equal(calls.filter((c) => c.startsWith('gh pr view')).length, 3);
  for (const patch of [
    { state: 'CLOSED' },
    { baseRefOid: head },
    { headRefOid: base },
    { statusCheckRollup: [check, check] },
  ]) {
    assert.equal(
      watch({ ...pr, ...patch }, /closed|Ambiguous/).filter((c) =>
        c.startsWith('gh pr view'),
      ).length,
      1,
    );
  }
  watch(pr, /monitoring stopped/, null);
  watch(pending, /Resume discovery/);
});
