import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { publisher, repo, base, head, integrity } from './release-fixtures.mjs';

import { createVersionState } from './version-state.mjs';
const api = 'gh api repos/' + repo + '/';
const main = base + '\trefs/heads/main';
const version = '1.9.9';

test('diagnose exactly the published base, pending work and numeric collisions', (t) => {
  const { state, tag } = createVersionState();
  const { invoke } = publisher(t);
  const preview = invoke('release:versions', [base], state).result;
  assert.deepEqual(
    preview.candidates.map((candidate) => candidate.kind),
    ['patch', 'minor', 'major'],
  );
  assert.ok(!Object.hasOwn(preview, 'worktreeMatchesTarget'));
  const r = invoke('release:versions', [base, '2.3.4'], state).result;
  assert.deepEqual(r.release, { commit: base, tag: tag.tag, integrity });
  assert.equal(r.worktreeMatchesTarget, false);
  assert.deepEqual(r.branch, {
    range: base + '..' + head,
    commits: [head],
    paths: ['skill.md'],
  });
  assert.deepEqual(
    [r.staged, r.unstaged, r.untracked],
    [['staged'], ['edited'], ['new file ']],
  );
  assert.deepEqual(
    r.candidates.map((c) => [c.kind, c.version, c.available]),
    [
      ['patch', '1.9.10', false],
      ['minor', '1.10.0', false],
      ['major', '2.0.0', true],
      ['explicit', '2.3.4', true],
    ],
  );
  for (const c of r.candidates.slice(0, 2)) assert.match(c.reason, /Occupied/);
  for (const target of ['1.10.0', '1.9.8', '1.9.9', '3.0.0-beta']) {
    const { result } = invoke('release:versions', [base, target], state, /^$/);
    assert.equal(result.candidates.at(-1).available, false);
  }
});

test('preview checks a prepared target without writes, hook activation or write access', (t) => {
  const { state } = createVersionState();
  const { invoke, root, write } = publisher(t);
  const file = root + '/package.json';
  const original = JSON.stringify({
    ...JSON.parse(readFileSync(file, 'utf8')),
    version: '2.0.0',
  });
  write('package.json', original);
  const { result, calls } = invoke('release:versions', [base, '2.0.0'], {
    ...state,
    'git rev-parse --git-path hooks': null,
    'gh repo view': null,
  });
  assert.equal(result.worktreeVersion, '2.0.0');
  assert.equal(result.worktreeMatchesTarget, true);
  assert.equal(readFileSync(file, 'utf8'), original);
  assert.ok(!calls.some((c) => /^(pnpm run|git (add|push|config))/.test(c)));
});

test('reject shallow or moved main, incomplete publication and inconsistent tags', (t) => {
  const { state, data, tag, run, plan, job, workflow, jobs } =
    createVersionState();
  const { invoke } = publisher(t);
  const reject = (patch, error) =>
    invoke('release:versions', [base], { ...state, ...patch }, error).calls;
  reject({ 'git rev-parse --is-shallow-repository': 'true' }, /history/);
  reject({ 'git ls-remote --refs': head + '\trefs/heads/main' }, /moved/);
  reject({ 'git ls-remote --refs': main }, /Missing/);
  reject(
    {
      'pnpm view': {
        ...data,
        version: '1.9.8',
        'dist-tags': { latest: '1.9.8' },
        versions: ['1.9.8'],
      },
    },
    /pending release/,
  );
  reject(
    {
      'pnpm view': {
        ...data,
        'dist.integrity': integrity.replaceAll('A', 'B'),
      },
    },
    /integrity/,
  );
  for (const patch of [
    { object: { ...tag.object, type: 'tag' } },
    { message: tag.message + tag.message },
    { object: { ...tag.object, sha: head } },
  ])
    reject(
      { [api + 'git/tags/' + tag.sha]: { ...tag, ...patch } },
      /annotated|integrity/,
    );
  function rejectPublication(key, response) {
    const calls = reject({ [key]: response }, /Resume delivery/);
    assert.ok(!calls.some((c) => c.startsWith('pnpm view')));
  }
  rejectPublication(workflow, { ...state[workflow], total_count: 2 });
  rejectPublication(jobs, { total_count: 1, jobs: [] });
  for (const patch of [
    { head_sha: head },
    { path: '.github/workflows/node.yml' },
    { status: 'in_progress' },
    { conclusion: 'failure' },
  ])
    rejectPublication(workflow, {
      total_count: 1,
      workflow_runs: [{ ...run, ...patch }],
    });
  for (const patch of [
    { head_sha: head },
    { status: 'in_progress' },
    { conclusion: 'skipped' },
    { conclusion: 'failure' },
  ])
    rejectPublication(jobs, {
      total_count: 2,
      jobs: [plan, { ...job, ...patch }],
    });
});

test('check committed version and current HEAD before push', (t) => {
  const { invoke } = publisher(t);
  const { state } = createVersionState('1.0.0');
  const args = [base, '1.1.0', '--head', head];
  const { result } = invoke('release:versions', args, state);
  assert.equal(result.committed.before, '1.0.0');
  assert.equal(result.committed.after, '1.1.0');
  invoke('release:versions', args.with(1, '1.2.0'), state, /Expected release/);
  invoke('release:versions', args.with(3, base), state, /HEAD moved/);
  invoke(
    'release:versions',
    args.with(3, 'worktree'),
    state,
    /Expected head SHA/,
  );
  invoke('release:versions', args.with(0, 'main'), state, /Expected main SHA/);
});
