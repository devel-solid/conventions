import assert from 'node:assert/strict';
import test from 'node:test';
import {
  publisher,
  base,
  head,
  merge,
  integrity,
  createRelease,
} from './release-fixtures.mjs';
import {
  api,
  queue,
  opened,
  writes,
  registry,
  tag,
  view,
  createDelivery,
} from './delivery.mjs';

const remote = 'git ls-remote --heads origin refs/heads/topic';
const tip = head + '\trefs/heads/topic';
const current = 'git branch --show-current';
const local = 'git branch --list';
const branch = api + 'branches/topic';
const remove = 'git branch -d -- topic';
const push = `git push --force-with-lease=refs/heads/topic:${head} origin --delete refs/heads/topic`;

function switched() {
  return ['git switch main', 'git merge --ff-only ' + merge];
}

function checkout(t) {
  const { invoke } = publisher(t);
  const state = {
    ...createDelivery().delivery,
    'git check-ref-format': '',
    'git status': '',
    'git worktree': '',
    [current]: queue('topic', 'main', 'main'),
    [local]: queue(head, head, head, ''),
    'git rev-parse refs/remotes/origin/main': merge,
    'git ls-remote --heads origin refs/heads/main': merge + '\trefs/heads/main',
    [opened]: '',
    [remote]: queue(tip, tip, '', ''),
    [branch]: { commit: { sha: head }, protected: false },
    'git switch': '',
    'git rev-parse HEAD': queue(base, merge),
    'git merge': '',
    'git push': '',
    'git for-each-ref': '',
    'git branch -d': '',
  };
  return (patch = {}, error, args = ['topic', ...createRelease()]) =>
    invoke('release:cleanup', args, { ...state, ...patch }, error);
}

test('cleanup verifies once and deletes only the merged revision with an exact lease', (t) => {
  const { calls, result } = checkout(t)();
  assert.ok(!Object.hasOwn(result, 'host'));
  assert.deepEqual(
    [result.main, result.remote, result.local],
    [merge, 'removed', 'removed'],
  );
  assert.equal(calls.filter((c) => c === registry).length, 1);
  assert.equal(calls.filter((c) => c.startsWith(opened)).length, 3);
  assert.ok(calls.indexOf(registry) < calls.indexOf('git switch main'));
  assert.deepEqual(writes(calls), [...switched(), push, remove]);
});

test('missing proof or an unrelated branch prevents branch changes', (t) => {
  const release = createRelease();
  const { annotation, run, plan, job } = createDelivery();
  const cleanup = checkout(t);
  const apply = ['topic', ...release];
  for (const [patch, args] of [
    [{ [tag]: { ...annotation, message: 'Integrity: ' + integrity } }, apply],
    [
      { [view]: { ...run, jobs: [plan, { ...job, conclusion: 'skipped' }] } },
      apply,
    ],
    [
      {
        [view]: {
          ...run,
          jobs: [plan, { ...job, steps: job.steps.toSpliced(2, 1) }],
        },
      },
      apply,
    ],
    [{ [registry]: null }, apply],
    [{}, ['other', ...release]],
    [{}, [release[0], 'topic', ...release.slice(1)]],
  ]) {
    const { calls } = cleanup(
      patch,
      /Release|publication|failed|dedicated|positive PR number/,
      args,
    );
    assert.deepEqual(writes(calls), []);
  }
});

test('unsafe worktrees, protection, stale refs and remote errors preserve branches', (t) => {
  const cleanup = checkout(t);
  for (const patch of [
    { [current]: 'unrelated' },
    { 'git status': 'modified' },
    { 'git worktree': 'worktree /other\0branch refs/heads/topic\0\0' },
    { [local]: base },
    { [remote]: null },
    { [remote]: base + '\trefs/heads/topic' },
    { [opened]: 'topic' },
    { [branch]: { commit: { sha: head }, protected: true } },
    {
      'gh repo view --json defaultBranchRef': {
        defaultBranchRef: { name: 'topic' },
      },
    },
    {
      'git ls-remote --heads origin refs/heads/main':
        base + '\trefs/heads/main',
    },
    { ['git merge-base --is-ancestor ' + head + ' origin/main']: null },
  ]) {
    const { calls, stderr } = cleanup(patch, /reason/);
    assert.equal(JSON.parse(stderr).npm, 'success');
    assert.deepEqual(writes(calls), []);
  }
  for (const patch of [
    { [remote]: queue(tip, base + '\trefs/heads/topic') },
    { [opened]: queue('', 'topic') },
    { [local]: queue(head, base) },
  ])
    assert.deepEqual(
      writes(cleanup(patch, /moved|another PR/).calls),
      switched(),
    );
});

test('cleanup resumes only the unfinished branch work after a partial failure', (t) => {
  const cleanup = checkout(t);
  const failed = cleanup({ 'git merge': null }, /failed/);
  assert.deepEqual(writes(failed.calls), switched());
  assert.equal(JSON.parse(failed.stderr).main, 'pending');
  assert.deepEqual(writes(cleanup({ 'git push': null }, /failed/).calls), [
    ...switched(),
    push,
  ]);
  const partial = JSON.parse(
    cleanup({ 'git branch -d': null }, /failed/).stderr,
  );
  assert.deepEqual([partial.remote, partial.local], ['removed', 'pending']);
  const done = { [current]: 'main', 'git rev-parse HEAD': merge };
  for (const [state, expected] of [
    [{ [remote]: '' }, [remove]],
    [{ [local]: '' }, [push]],
    [{ [remote]: '', [local]: '' }, []],
  ])
    assert.deepEqual(writes(cleanup({ ...done, ...state }).calls), expected);
});
