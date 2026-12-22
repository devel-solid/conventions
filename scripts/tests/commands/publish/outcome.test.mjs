import assert from 'node:assert/strict';
import test from 'node:test';
import {
  publisher,
  base,
  head,
  merge,
  release,
  repo,
  target,
  name,
  integrity,
} from './tools.mjs';
const tree = 'd'.repeat(40);
const pr = {
  number: 4,
  state: 'MERGED',
  baseRefName: 'main',
  headRefName: 'topic',
  headRefOid: head,
  isCrossRepository: false,
  mergeCommit: { oid: merge },
};
const prepare = 'Verify downloaded bytes, reconcile npm and bind the tag';
const verify = 'Verify registry metadata, downloaded bytes and remote tag';
const success = { status: 'completed', conclusion: 'success' };
const steps = ['Download the approved PR tarball', prepare, verify].map(
  (name) => ({ name, ...success }),
);
const plan = { name: 'plan', ...success };
const job = { name: 'Publish to npm', steps, ...success };
const run = {
  ...success,
  databaseId: 3,
  attempt: 1,
  headSha: merge,
  event: 'push',
  headBranch: 'main',
  jobs: [plan, job],
};
const validation = {
  ...success,
  id: 11,
  run_attempt: 2,
  path: '.github/workflows/node.yml',
  event: 'pull_request',
  display_title: 'Validate PR 4',
  head_sha: head,
  html_url: 'https://github.com/' + repo + '/actions/runs/11',
};
const evidence = {
  pr: 4,
  base,
  head,
  tree,
  runId: 11,
  attempt: 2,
  artifactId: 20,
  digest: 'sha256:' + 'e'.repeat(64),
};
const message = (record) =>
  'Integrity: ' + integrity + '\nRelease: ' + JSON.stringify(record);
const annotation = {
  sha: head,
  object: { type: 'commit', sha: merge },
  tag: 'conventions-v' + target,
  message: message(evidence),
};
const registry =
  'pnpm view ' +
  name +
  '@' +
  target +
  ' --json --registry https://registry.npmjs.org/';
const metadata = { name, version: target, dist: { integrity } };
const api = 'gh api repos/' + repo + '/';
const attempt = api + 'actions/runs/11/attempts/2';
const tag = api + 'git/tags/' + head;
const view = 'gh run view 3 --json';
const delivery = {
  'gh pr view': pr,
  'git merge-base': '',
  ['git rev-parse ' + merge + '^1']: base,
  'gh run list': [run],
  [view]: run,
  ['git rev-parse ' + merge + '^{tree}']: tree,
  [registry]: metadata,
  [attempt]: validation,
  [api + 'git/ref/tags/' + annotation.tag]: {
    object: { type: 'tag', sha: head },
  },
  [tag]: annotation,
};
const queue = (...queue) => ({ queue });

test('bind the exact merged PR, publication attempt, inspection, tag and registry evidence', (t) => {
  const { invoke } = publisher(t);
  const verify = (patch = {}, error, args = release) =>
    invoke('publish:verify', args, { ...delivery, ...patch }, error);
  const { result, calls } = verify();
  assert.equal(result.npm, 'success');
  assert.equal(result.merge, merge);
  assert.deepEqual(result.validation, {
    run: 11,
    attempt: 2,
    url: validation.html_url,
    tree,
  });
  assert.equal(result.artifactId, 20);
  assert.equal(result.digest, evidence.digest);
  assert.equal(result.tag, annotation.tag);
  assert.equal(result.integrity, integrity);
  assert.ok(!calls.some((c) => c.includes('--log')));
  assert.equal(calls.filter((c) => c === registry).length, 1);
  verify({}, /VERSION/, release.slice(0, -1));
  verify({}, /Expected release/, [...release.slice(0, -1), '1.1.1']);
  verify({ 'git show': { name, version: '1.0.0' } }, /advance main/);
  for (const patch of [{ state: 'CLOSED' }, { headRefOid: base }])
    verify({ 'gh pr view': { ...pr, ...patch } }, /merged PR/);
  for (const jobs of [
    [plan],
    [{ ...plan, conclusion: 'failure' }, job],
    [plan, { ...job, conclusion: 'failure' }],
    [plan, { ...job, steps: steps.slice(0, -1) }],
  ])
    verify({ [view]: { ...run, jobs } }, /success/);
  for (const invalid of [
    'Integrity: ' + integrity,
    annotation.message + '\n' + annotation.message,
    'Release: {',
    ...[
      { pr: 3 },
      { head: base },
      { base: merge },
      { tree: head },
      { artifactId: 0 },
      { attempt: 0 },
      { runId: null },
      { digest: 'other' },
    ].map((patch) => message({ ...evidence, ...patch })),
  ])
    verify(
      { [tag]: { ...annotation, message: invalid } },
      /Release|release|artifact|another PR|tree differs|Invalid syntax/,
    );
  for (const patch of [
    { name: 'other' },
    { version: '0.0.0' },
    { dist: { integrity: integrity.replaceAll('A', 'B') } },
  ])
    verify({ [registry]: { ...metadata, ...patch } }, /equal|integrity/);
  for (const patch of [
    { run_attempt: 1 },
    { head_sha: base },
    { conclusion: 'failure' },
    { path: 'other' },
    { display_title: 'Validate PR 3' },
  ])
    verify({ [attempt]: { ...validation, ...patch } }, /validation attempt/);
  for (const patch of [
    { sha: base },
    { object: { ...annotation.object, sha: base } },
    { message: annotation.message.replace(integrity, 'mismatch') },
  ])
    verify({ [tag]: { ...annotation, ...patch } }, /annotated|integrity/);
});

test('resume a disconnected watch on the same attempt and query npm only after success', (t) => {
  const { invoke } = publisher(t);
  const active = { ...run, status: 'in_progress' };
  const follow = (patch, error) =>
    invoke(
      'publish:verify',
      release,
      { ...delivery, 'gh run list': [active], 'gh run watch': null, ...patch },
      error,
    );
  const { calls } = follow({
    'gh run list': queue([], [{ ...active, headSha: head }], [active]),
    [view]: queue(active, run),
  });
  assert.equal(calls.filter((c) => c.startsWith('gh run watch')).length, 2);
  for (const patch of [
    { attempt: 2 },
    { headSha: head },
    { databaseId: 77 },
    { conclusion: 'failure' },
    { conclusion: 'cancelled' },
  ])
    follow({ [view]: { ...run, ...patch } }, /changed|ended/);
  assert.ok(!follow({ [view]: active }, /pending/).calls.includes(registry));
  for (const list of [[run, run], [{ ...run, attempt: undefined }], null])
    assert.equal(
      follow({ 'gh run list': list }, /Ambiguous|Invalid|failed/).calls.filter(
        (c) => c.startsWith('gh run list'),
      ).length,
      1,
    );
});

const remote = 'git ls-remote --heads origin refs/heads/topic';
const tip = head + '\trefs/heads/topic';
const current = 'git branch --show-current';
const local = 'git branch --list';
const opened = 'gh api --paginate';
const branch = api + 'branches/topic';
const apply = ['topic', ...release];
const writes = (calls) =>
  calls.filter((c) =>
    /^git (switch |merge |push |branch -d |update-ref )/.test(c),
  );
const update =
  'pnpm add --global ' +
  name +
  '@' +
  target +
  ' --registry https://registry.npmjs.org/';
const remove = 'git branch -d -- topic';
const push = `git push --force-with-lease=refs/heads/topic:${head} origin --delete refs/heads/topic`;
const switched = ['git switch main', 'git merge --ff-only ' + merge];

function checkout(t) {
  const { root, invoke } = publisher(t);
  const list = (version) => [{ dependencies: { [name]: { version } } }];
  const state = {
    ...delivery,
    'pnpm bin': root + '/global',
    'pnpm list': queue(list('1.0.0'), list(target)),
    'conventions --version': queue('1.0.0', target),
    'pnpm add': '',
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
  return (patch = {}, error, command = 'publish:cleanup', args = apply) =>
    invoke(command, args, { ...state, ...patch }, error);
}

test('cleanup verifies once, updates the CLI and deletes only the merged revision with an exact lease', (t) => {
  const { calls, result } = checkout(t)();
  assert.equal(result.host.status, 'updated');
  assert.deepEqual(
    [result.main, result.remote, result.local],
    [merge, 'removed', 'removed'],
  );
  assert.equal(calls.filter((c) => c === registry).length, 1);
  assert.equal(calls.filter((c) => c.startsWith(opened)).length, 3);
  assert.ok(calls.indexOf(registry) < calls.indexOf(update));
  assert.ok(calls.indexOf(update) < calls.indexOf(push));
  assert.deepEqual(writes(calls), [...switched, push, remove]);
});

test('missing proof or an unrelated branch stops both installation and deletion', (t) => {
  const cleanup = checkout(t);
  for (const [patch, args] of [
    [{ [tag]: { ...annotation, message: 'Integrity: ' + integrity } }, apply],
    [
      { [view]: { ...run, jobs: [plan, { ...job, conclusion: 'skipped' }] } },
      apply,
    ],
    [{ [registry]: null }, apply],
    [{}, ['other', ...release]],
    [{}, apply.slice(0, -1)],
  ]) {
    const { calls } = cleanup(
      patch,
      /Release|success|failed|dedicated|VERSION/,
      'publish:cleanup',
      args,
    );
    assert.ok(!calls.includes(update));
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
    assert.equal(JSON.parse(stderr).host.status, 'updated');
    assert.deepEqual(writes(calls), []);
  }
  for (const patch of [
    { [remote]: queue(tip, base + '\trefs/heads/topic') },
    { [opened]: queue('', 'topic') },
    { [local]: queue(head, base) },
  ])
    assert.deepEqual(
      writes(cleanup(patch, /moved|another PR/).calls),
      switched,
    );
});

test('cleanup resumes only the unfinished branch work after a partial failure', (t) => {
  const cleanup = checkout(t);
  const failed = cleanup({ 'git merge': null }, /failed/);
  assert.deepEqual(writes(failed.calls), switched);
  assert.equal(JSON.parse(failed.stderr).main, 'pending');
  assert.deepEqual(writes(cleanup({ 'git push': null }, /failed/).calls), [
    ...switched,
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

test('a failed host update leaves verified npm and cleanup intact and can be retried on its own', (t) => {
  const cleanup = checkout(t);
  const partial = JSON.parse(
    cleanup({ 'pnpm add': null }, /Retry local CLI/).stderr,
  );
  assert.equal(partial.host.status, 'failed');
  assert.deepEqual(
    [partial.npm, partial.remote, partial.local],
    ['success', 'removed', 'removed'],
  );
  const { calls, result } = cleanup({}, null, 'publish:host', release);
  assert.equal(result.host.status, 'updated');
  assert.ok(calls.includes(update));
  assert.deepEqual(writes(calls), []);
  assert.ok(!calls.some((c) => c.startsWith(opened)));
  const failed = cleanup({}, /Expected release/, 'publish:host', [
    ...release.slice(0, -1),
    '2.0.0',
  ]);
  assert.ok(!failed.calls.includes(update));
});
