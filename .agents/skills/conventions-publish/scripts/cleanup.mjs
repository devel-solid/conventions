import assert from 'node:assert/strict';
import { cli, repo } from './tools.mjs';
import { outcome } from './outcome.mjs';
import { updateHost } from './host-cli.mjs';

function localState(io, branch, head) {
  const { git } = io;
  const current = git(['branch', '--show-current']);
  assert.ok(current === 'main' || current === branch, 'Unrelated checkout');
  assert.equal(
    git(['status', '--porcelain', '--untracked-files=all']),
    '',
    'Pending checkout changes',
  );
  const worktrees = git(['worktree', 'list', '--porcelain', '-z']).split(
    '\0\0',
  );
  for (const entry of worktrees) {
    const fields = entry.split('\0');
    if (fields.includes('worktree ' + io.root)) continue;
    assert.ok(
      !fields.includes('branch refs/heads/' + branch) &&
        !fields.includes('branch refs/heads/main'),
      'Branch in another worktree',
    );
  }
  const tip = git(['branch', '--list', '--format=%(objectname)', '--', branch]);
  assert.ok(!tip || tip === head, 'Local branch moved');
  if (tip) git(['merge-base', '--is-ancestor', head, 'origin/main']);
  return { current, tip };
}

function remoteTip(git, ref) {
  const value = git(['ls-remote', '--heads', 'origin', ref]);
  if (!value) return '';
  const [tip, name] = value.split('\t');
  assert.equal(name, ref, 'Ambiguous remote branch');
  return tip;
}

function remoteState(io, branch, head) {
  const pulls = io
    .gh([
      'api',
      '--paginate',
      'repos/' + repo + '/pulls?state=open&per_page=100',
      '--jq',
      '.[] | .head.ref, .base.ref',
    ])
    .split('\n');
  assert.ok(!pulls.includes(branch), 'Branch used by another PR');
  const remote = remoteTip(io.git, 'refs/heads/' + branch);
  if (remote) {
    const info = JSON.parse(
      io.gh([
        'api',
        'repos/' + repo + '/branches/' + encodeURIComponent(branch),
      ]),
    );
    assert.ok(
      remote === head && info.commit.sha === head && info.protected === false,
      'Remote branch moved or protected',
    );
  }
  return remote;
}

export async function cleanup([mode, ...args], io) {
  assert.ok(
    ['plan', 'apply', 'host'].includes(mode),
    'Expected plan, apply or host',
  );
  const branch = mode === 'host' ? undefined : args.shift();
  const result = await outcome(args, io);
  if (mode !== 'host')
    assert.equal(branch, result.branch, 'Expected dedicated source branch');
  if (mode !== 'plan') result.host = updateHost(result.version, io.host);
  if (mode !== 'host') cleanupBranches(mode, result, io);
  if (result.host?.status === 'failed')
    throw new Error(
      JSON.stringify({ ...result, resume: 'Retry local CLI update only' }),
    );
  return result;
}

function cleanupBranches(mode, result, io) {
  Object.assign(result, {
    main: 'pending',
    remote: 'pending',
    local: 'pending',
  });
  try {
    const { branch, head, defaultBranch } = result;
    assert.ok(
      branch &&
        defaultBranch &&
        branch !== defaultBranch &&
        branch !== 'main' &&
        !branch.startsWith('-'),
      'Expected dedicated source branch',
    );
    const { git } = io;
    const ref = 'refs/heads/' + branch;
    git(['check-ref-format', ref]);
    const currentDefault = JSON.parse(
      io.gh(['repo', 'view', '--json', 'defaultBranchRef']),
    ).defaultBranchRef?.name;
    assert.equal(
      currentDefault,
      defaultBranch,
      'Default branch changed during verification',
    );
    const state = localState(io, branch, head);
    const main = git(['rev-parse', 'refs/remotes/origin/main']);
    assert.equal(
      remoteTip(git, 'refs/heads/main'),
      main,
      'Refresh origin/main before cleanup',
    );
    git(['merge-base', '--is-ancestor', 'refs/heads/main', main]);
    if (!remoteState(io, branch, head)) result.remote = 'absent';
    if (!state.tip) result.local = 'absent';
    if (mode === 'plan') return;
    if (state.current !== 'main') git(['switch', 'main']);
    if (git(['rev-parse', 'HEAD']) !== main) git(['merge', '--ff-only', main]);
    assert.equal(git(['rev-parse', 'HEAD']), main, 'Main did not fast-forward');
    result.main = main;
    const refreshed = localState(io, branch, head);
    assert.ok(
      refreshed.current === 'main' && refreshed.tip === state.tip,
      'Checkout changed',
    );
    if (result.remote === 'pending') {
      if (remoteState(io, branch, head)) {
        git([
          'push',
          '--force-with-lease=' + ref + ':' + head,
          'origin',
          '--delete',
          ref,
        ]);
        assert.equal(remoteTip(git, ref), '', 'Remote deletion unconfirmed');
        result.remote = 'removed';
      } else result.remote = 'absent';
    }
    const tracking = 'refs/remotes/origin/' + branch;
    if (git(['for-each-ref', '--format=%(objectname)', tracking]) === head)
      git(['update-ref', '-d', tracking, head]);
    if (state.tip) {
      assert.equal(
        remoteState(io, branch, head),
        '',
        'Remote branch recreated',
      );
      git(['merge-base', '--is-ancestor', head, 'refs/heads/main']);
      const local = localState(io, branch, head);
      assert.ok(
        local.current === 'main' && local.tip === head,
        'Local branch changed',
      );
      git(['branch', '-d', '--', branch]);
      assert.equal(
        git(['branch', '--list', '--format=%(objectname)', '--', branch]),
        '',
        'Local deletion unconfirmed',
      );
      result.local = 'removed';
    }
  } catch (error) {
    throw new Error(
      JSON.stringify({
        ...result,
        reason:
          error instanceof SyntaxError
            ? 'Invalid cleanup evidence'
            : error.message,
        resume: 'Recheck delivery and resume outstanding work only',
      }),
    );
  }
}
cli(import.meta.url, cleanup);
