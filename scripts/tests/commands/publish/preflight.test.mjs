import test from 'node:test';
import assert from 'node:assert/strict';
import {
  publisher,
  repo,
  base,
  head,
  release,
  repository,
  integrity,
} from './tools.mjs';
import { validation } from '../../archive.mjs';
const required = 'Conventions PR validation';
const rule = {
  strict_required_status_checks_policy: true,
  required_status_checks: [{ context: required, integration_id: 15368 }],
};
const rules = [
  'deletion',
  'non_fast_forward',
  'pull_request',
  'required_status_checks',
].map((type) => ({ type, ruleset_id: 1, parameters: rule }));
const check = {
  name: required,
  conclusion: 'SUCCESS',
  detailsUrl: 'https://github.com/' + repo + '/actions/runs/42/job/3',
};
const pr = {
  number: 4,
  headRefName: 'topic',
  baseRefName: 'main',
  state: 'OPEN',
  isDraft: false,
  isCrossRepository: false,
  headRefOid: head,
  baseRefOid: base,
  mergeStateStatus: 'CLEAN',
  statusCheckRollup: [check],
};
const tree = 'f'.repeat(40);
const {
  job,
  run,
  artifact,
  responses: evidence,
} = validation(
  {
    number: pr.number,
    base: { ref: 'main' },
    head: { sha: head, repo: { full_name: repo } },
  },
  { base, tree, version: release[3], attempt: 1, integrity },
  'sha256:' + 'b'.repeat(64),
);
const branchRules = 'gh api repos/' + repo + '/rules/branches/main';
const responses = {
  [branchRules]: rules,
  'gh api': { enforcement: 'active', bypass_actors: [] },
  'gh pr list': [pr],
  'gh pr view': pr,
  'gh run list': [],
  'git merge-base --is-ancestor': '',
  ['git rev-parse ' + head + '^{tree}']: tree,
  ...evidence(),
};

test('reject access errors without disclosing output and report tool, origin and hook drift before proceeding', (t) => {
  const { invoke, write } = publisher(t);
  const start = (patch, error) =>
    invoke('publish:start', [], patch, error).calls;
  for (const k of ['gh auth status', 'gh repo view', 'pnpm --version'])
    start({ [k]: null }, /failed/);
  for (const p of [
    { viewerPermission: 'READ' },
    { isArchived: true },
    { nameWithOwner: 'other' },
  ])
    start({ 'gh repo view': { ...repository, ...p } }, /write access/);
  const inactive = { 'git rev-parse --git-path hooks': '.git/hooks' };
  assert.ok(
    !start(inactive, /Inactive/).some((c) => c.startsWith('git config')),
  );
  const rejectLocally = (patch) =>
    assert.ok(!start(patch, /pinned|origin/).some((c) => c.startsWith('gh')));
  rejectLocally({ 'git remote get-url --push': 'other' });
  rejectLocally({ 'pnpm --version': '11' });
  write('.nvmrc', '20');
  rejectLocally({});
});

test('read each endpoint once per phase, recheck strict protection and require exact eligible revision and attempt', (t) => {
  const { invoke } = publisher(t);
  const merge = (patch = {}, error, args = release) =>
    invoke('publish:merge-check', args, { ...responses, ...patch }, error);
  const start = invoke('publish:start', [], responses),
    ready = merge();
  assert.equal(start.result.main, base);
  assert.equal(ready.result.run.attempt, 1);
  assert.equal(ready.result.version.after, release[3]);
  for (const phase of [start, ready]) {
    const calls = phase.calls.filter((c) => c.startsWith('gh'));
    assert.equal(calls.length, phase === start ? 6 : 8);
    assert.equal(new Set(calls).size, calls.length);
    assert.ok(calls.includes(branchRules));
  }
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

test('watch waits for registration and stops on a conflicting, failed or missing check', (t) => {
  const { invoke } = publisher(t);
  const watch = (value, error, status = '') =>
    invoke(
      'publish:watch',
      release.slice(0, -1),
      { 'gh pr view': value, 'gh pr checks': status },
      error,
    ).calls;
  const pending = { ...pr, statusCheckRollup: [] };
  const calls = watch({ queue: [pending, pr] });
  assert.equal(calls.at(-1), 'gh pr checks 4 --required --watch');
  assert.equal(calls.filter((c) => c.startsWith('gh pr view')).length, 2);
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
