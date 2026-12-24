import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  publisher,
  repo,
  name,
  base,
  head,
  merge,
  integrity,
} from './tools.mjs';

const version = '1.9.9',
  oid = merge;
const api = 'gh api repos/' + repo + '/';
const workflow =
  api +
  'actions/workflows/publish.yml/runs?branch=main&event=push&head_sha=' +
  base;
const jobs = api + 'actions/runs/41/attempts/2/jobs';
const main = base + '\trefs/heads/main';

function createVersionState() {
  const data = {
    name,
    version,
    versions: [version, '1.10.0'],
    'dist-tags': { latest: version },
    'dist.integrity': integrity,
  };
  const tag = {
    sha: oid,
    tag: 'conventions-v' + version,
    object: { type: 'commit', sha: base },
    message: 'Integrity: ' + integrity + '\n',
  };
  const job = {
    name: 'Publish to npm',
    head_sha: base,
    status: 'completed',
    conclusion: 'success',
  };
  const run = {
    ...job,
    id: 41,
    run_attempt: 2,
    path: '.github/workflows/publish.yml',
    head_branch: 'main',
    event: 'push',
  };
  const state = {
    'git rev-parse --is-shallow-repository': 'false',
    'git ls-remote --refs': [
      main,
      oid + '\trefs/tags/' + tag.tag,
      head + '\trefs/tags/conventions-v1.9.10',
    ].join('\n'),
    ['git show ' + base + ':package.json']: { name, version },
    [workflow]: { total_count: 1, workflow_runs: [run] },
    [jobs]: { total_count: 1, jobs: [job] },
    [api + 'git/tags/' + oid]: tag,
    'pnpm view': data,
    'git merge-base': base,
    'git rev-list': head,
    'git diff --name-only -z': { queue: ['skill.md\0', 'edited\0'] },
    'git diff --cached': 'staged\0',
    'git ls-files': 'new file \0',
  };

  return { state, data, tag, run, job };
}

test('diagnose exactly the published base, pending work and numeric collisions', (t) => {
  const { state, tag } = createVersionState();
  const { invoke } = publisher(t);
  const r = invoke('tooling-publish-versions', [base, '2.3.4'], state).result;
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
    const { result } = invoke(
      'tooling-publish-versions',
      [base, target],
      state,
      /.*/,
    );
    assert.equal(result.candidates.at(-1).available, false);
  }
});

test('preview checks a prepared target without writes, hook activation or write access', (t) => {
  const { state } = createVersionState();
  const { invoke, root } = publisher(t);
  const file = root + '/package.json';
  const original = readFileSync(file, 'utf8');
  const { result, calls } = invoke(
    'tooling-publish-versions',
    [base, '2.0.0'],
    {
      ...state,
      ['pnpm --filter ' +
      name +
      ' --fail-if-no-match pkg get name version private license bin --json']: {
        [name]: { name, version: '2.0.0', bin: { conventions: 'cli.js' } },
      },
      'git rev-parse --git-path hooks': null,
      'gh repo view': null,
    },
  );
  assert.equal(result.worktreeVersion, '2.0.0');
  assert.equal(result.worktreeMatchesTarget, true);
  assert.equal(readFileSync(file, 'utf8'), original);
  assert.ok(!calls.some((c) => /^(pnpm run|git (add|push|config))/.test(c)));
});

test('reject shallow or moved main, incomplete publication and inconsistent tags', (t) => {
  const { state, data, tag, run, job } = createVersionState();
  const { invoke } = publisher(t);
  const reject = (patch, error) =>
    invoke('tooling-publish-versions', [base], { ...state, ...patch }, error)
      .calls;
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
      { [api + 'git/tags/' + oid]: { ...tag, ...patch } },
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
    rejectPublication(jobs, { total_count: 1, jobs: [{ ...job, ...patch }] });
});
