import test from 'node:test';
import assert from 'node:assert/strict';
import { publisher, base, head, repo, createRelease } from './tools.mjs';
import { branchRules, createPreflight } from './preflight.mjs';

test('read each endpoint once per phase, recheck strict protection and require exact eligible revision and attempt', (t) => {
  const release = createRelease();
  const { rules, pr, job, run, artifact, evidence, responses } =
    createPreflight();
  const { invoke } = publisher(t);
  const merge = (patch = {}, error, args = release) =>
    invoke(
      'tooling-publish-check-merge',
      args,
      { ...responses, ...patch },
      error,
    );
  const ready = merge();
  assert.equal(ready.result.run.attempt, 1);
  assert.equal(ready.result.version.after, release[3]);
  const requests = ready.calls.filter((c) => c.startsWith('gh'));
  assert.equal(requests.length, 8);
  assert.equal(new Set(requests).size, requests.length);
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
    { statusCheckRollup: [] },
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
  merge({}, /VERSION/, release.slice(0, -1));
  merge({}, /Expected release/, [...release.slice(0, -1), '1.2.0']);
  merge({ 'git show': { name: '@' + repo, version: '1.0.0' } }, /advance main/);
});
