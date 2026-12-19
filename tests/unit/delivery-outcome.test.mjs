import assert from 'node:assert/strict';
import test from 'node:test';
import { outcome } from '../../.agents/skills/conventions-ci/scripts/outcome.mjs';
import {
  origin,
  repo,
} from '../../.agents/skills/conventions-ci/scripts/tools.mjs';
import { cleanup } from '../../.agents/skills/conventions-ci/scripts/cleanup.mjs';

const base = 'a'.repeat(40),
  head = 'b'.repeat(40),
  merge = 'c'.repeat(40),
  args = ['4', base, head];
const integrity = 'sha512-' + 'a'.repeat(86) + '==';
function fixture() {
  const pr = {
    number: 4,
    state: 'MERGED',
    baseRefName: 'main',
    headRefName: 'topic',
    headRefOid: head,
    isCrossRepository: false,
    mergeCommit: { oid: merge },
  };
  const run = {
    databaseId: 3,
    attempt: 1,
    headSha: merge,
    event: 'push',
    headBranch: 'main',
    status: 'completed',
    conclusion: 'success',
    jobs: [
      { name: 'plan', conclusion: 'success' },
      { name: 'Publish to npm', conclusion: 'skipped' },
    ],
  };
  const pkg = {
    name: '@devel-solid/conventions',
    bin: { conventions: 'dist/cli.js' },
    engines: { pnpm: '12' },
    version: '1.0.0',
  };
  const io = {
    pr,
    run,
    root: '/repo',
    node: '24',
    pnpm: () => '12',
    read: (p) => (p === '.nvmrc' ? '24' : JSON.stringify(pkg)),
    version: pkg.version,
    git: ([command, path]) => {
      if (command === 'remote') return origin;
      if (command === 'rev-parse')
        return path === '--show-toplevel' ? '/repo' : base;
      if (command === 'show')
        return JSON.stringify({
          ...pkg,
          version: path.startsWith(merge) ? io.version : pkg.version,
        });
      if (command === 'merge-base') return '';
      throw Error(command);
    },
    gh: ([cmd, arg, ...rest]) => {
      if (cmd === 'auth') return '';
      if (cmd === 'repo')
        return JSON.stringify({
          nameWithOwner: repo,
          isArchived: false,
          viewerPermission: 'WRITE',
          defaultBranchRef: { name: 'main' },
        });
      if (cmd === 'pr') return JSON.stringify(pr);
      if (cmd === 'run' && rest.includes('--log')) return io.log;
      if (cmd === 'run') return JSON.stringify(arg === 'list' ? [run] : run);
      if (cmd === 'api')
        return JSON.stringify(
          arg.includes('/ref/')
            ? { object: { type: 'tag', sha: head } }
            : {
                object: { type: 'commit', sha: merge },
                tag: 'conventions-v1.1.0',
                message: 'Integrity: ' + integrity,
              },
        );
      throw Error(cmd);
    },
  };
  return io;
}
test('only the exact successful main plan and skipped publish prove ordinary delivery', () => {
  assert.equal(outcome(args, fixture()).npm, 'skipped');
  for (const mutate of [
    (io) => (io.pr.state = 'CLOSED'),
    (io) => (io.pr.headRefOid = base),
    (io) => (io.run.jobs[0].conclusion = 'failure'),
    (io) => (io.run.headSha = head),
    (io) => (io.run.conclusion = 'cancelled'),
    (io) => delete io.run.attempt,
    (io) => io.run.jobs.pop(),
    (io) => (io.version = '1.1.0'),
  ]) {
    const io = fixture();
    mutate(io);
    assert.throws(() => outcome(args, io));
  }
});
test('a release requires matching artifact, tag and registry evidence even after a green run', () => {
  const io = fixture();
  io.version = '1.1.0';
  const release = [...args, io.version, integrity];
  assert.throws(() => outcome(release, io), /Publish/);
  const publish = io.run.jobs[1];
  publish.conclusion = 'success';
  publish.steps = [
    'Download the approved PR tarball',
    'Verify downloaded bytes, reconcile npm and bind the tag',
    'Verify registry metadata, downloaded bytes and remote tag',
  ].map((name) => ({ name, conclusion: 'success' }));
  io.log =
    'Verified PR artifact 20 from run 11 attempt 1 for @devel-solid/conventions@1.1.0 at ' +
    merge +
    ' with ' +
    integrity;
  assert.throws(() => outcome(release, io), /npm evidence/);
  io.log +=
    '\r\nRegistry identity and downloaded archive integrity verified for @devel-solid/conventions@1.1.0.';
  assert.equal(outcome(release, io).npm, 'success');
  assert.throws(() =>
    outcome([...args, '1.1.0', integrity.replaceAll('a', 'b')], io),
  );
});

const apply = ['apply', 'topic', ...args];
function checkout(patch = {}) {
  const io = fixture();
  const git = io.git,
    gh = io.gh;
  const state = {
    current: 'topic',
    local: head,
    remote: head,
    main: base,
    open: [],
    writes: [],
    ...patch,
  };
  io.gh = (command) => {
    if (command[0] === 'api')
      return command.includes('--paginate')
        ? state.open.flat().join('\n')
        : JSON.stringify({
            commit: { sha: state.remote },
            protected: !!state.protected,
          });
    if (command[0] === 'repo' && state.defaultBranch)
      return JSON.stringify({
        ...JSON.parse(gh(command)),
        defaultBranchRef: { name: state.defaultBranch },
      });
    return gh(command);
  };
  io.git = (command) => {
    const [op, key] = command;
    if (state.fail === op) throw Error('Failed ' + op);
    if (op === 'branch' && key === '--show-current') return state.current;
    if (op === 'branch' && key === '--list') return state.local;
    if (op === 'status') return state.dirty ? ' M something' : '';
    if (op === 'worktree')
      return state.busy ? 'worktree /other\0branch refs/heads/topic\0' : '';
    if (op === 'rev-parse' && key === 'refs/remotes/origin/main') return merge;
    if (op === 'rev-parse' && key === 'HEAD') return state.main;
    if (op === 'ls-remote') {
      const ref = command.at(-1);
      if (ref === 'refs/heads/main') return merge + '\t' + ref;
      if (state.lookupError) throw Error('lookup failed');
      return state.remote ? state.remote + '\t' + ref : '';
    }
    if (op === 'check-ref-format' || op === 'for-each-ref') return '';
    if (op === 'merge-base' && state.noAncestry && command[2] === head)
      throw Error('ancestry');
    if (['merge', 'switch', 'push', 'branch'].includes(op)) {
      state.writes.push(command);
      if (op === 'merge') state.main = merge;
      if (op === 'switch') state.current = 'main';
      if (op === 'push') state.remote = '';
      if (op === 'branch') {
        assert.equal(key, '-d');
        if (state.localError) throw Error('local deletion failed');
        state.local = '';
      }
      return '';
    }
    return git(command);
  };
  return { io, state };
}

test('cleanup preview is read-only and application uses a fast-forward and exact deletion lease', () => {
  const { io, state } = checkout();
  assert.equal(cleanup(['plan', ...apply.slice(1)], io).remote, 'pending');
  assert.deepEqual(state.writes, []);
  const result = cleanup(apply, io);
  assert.equal(result.local, 'removed');
  assert.equal(result.remote, 'removed');
  assert.deepEqual(state.writes, [
    ['switch', 'main'],
    ['merge', '--ff-only', merge],
    [
      'push',
      '--force-with-lease=refs/heads/topic:' + head,
      'origin',
      '--delete',
      'refs/heads/topic',
    ],
    ['branch', '-d', '--', 'topic'],
  ]);
});
test('cleanup preserves branches when ownership, use, ancestry or protection conflicts', () => {
  for (const patch of [
    { current: 'other' },
    { defaultBranch: 'topic' },
    { protected: true },
    { remote: base },
    { local: base },
    { open: [['topic', 'main']] },
    { open: [['other', 'topic']] },
    { dirty: true },
    { busy: true },
    { noAncestry: true },
  ]) {
    const { io, state } = checkout(patch);
    assert.throws(() => cleanup(apply, io));
    assert.deepEqual(state.writes, []);
  }
  const { io, state } = checkout({ fail: 'merge' });
  assert.throws(() => cleanup(apply, io), /Failed merge/);
  assert.deepEqual(state.writes, [['switch', 'main']]);
  assert.throws(() => cleanup(['apply', 'wrong', ...args], io), /dedicated/);
});

test('a lookup failure never means remote absence', () => {
  const { io, state } = checkout({ lookupError: true });
  assert.throws(() => cleanup(apply, io), /lookup failed/);
  assert.deepEqual(state.writes, []);
});
test('cleanup reports partial results and resumes after the last confirmed effect', () => {
  const { io, state } = checkout({ localError: true });
  assert.throws(
    () => cleanup(apply, io),
    (e) => {
      const partial = JSON.parse(e.message);
      return partial.remote === 'removed' && partial.local === 'pending';
    },
  );
  state.localError = false;
  state.writes = [];
  assert.equal(cleanup(apply, io).remote, 'absent');
  assert.deepEqual(state.writes, [['branch', '-d', '--', 'topic']]);
  state.writes = [];
  assert.equal(cleanup(apply, io).local, 'absent');
  assert.deepEqual(state.writes, []);
});
test('remote failure retains local branch and a remote-only retry never deletes locally', () => {
  const { io, state } = checkout({ fail: 'push' });
  assert.throws(() => cleanup(apply, io), /Failed push/);
  assert.equal(state.local, head);
  const retry = checkout({ current: 'main', main: merge, local: '' });
  assert.equal(cleanup(apply, retry.io).local, 'absent');
  assert.deepEqual(
    retry.state.writes.map(([op]) => op),
    ['push'],
  );
});
