import assert from 'node:assert/strict';
import test from 'node:test';
import { outcome } from '../../../../.agents/skills/conventions-publish/scripts/outcome.mjs';
import {
  origin,
  repo,
} from '../../../../.agents/skills/conventions-publish/scripts/tools.mjs';
import { cleanup } from '../../../../.agents/skills/conventions-publish/scripts/cleanup.mjs';

const base = 'a'.repeat(40),
  head = 'b'.repeat(40),
  merge = 'c'.repeat(40),
  testMerge = 'd'.repeat(40),
  target = '1.1.0',
  release = ['4', base, head, target];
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
      { name: 'Publish to npm', conclusion: 'success' },
    ],
  };
  const manifest = {
    name: '@devel-solid/conventions',
    bin: { conventions: 'dist/cli.js' },
    engines: { pnpm: '12' },
    version: '1.0.0',
  };
  const job = run.jobs[1];
  const prepare = 'Verify downloaded bytes, reconcile npm and bind the tag';
  const verify = 'Verify registry metadata, downloaded bytes and remote tag';
  job.steps = ['Download the approved PR tarball', prepare, verify].map(
    (name) => ({ name, conclusion: 'success' }),
  );
  const line = (job, step, message) =>
    [job, step, '2026-12-19T22:20:55.4808214Z ' + message].join('\t');
  const pkg = '@devel-solid/conventions@' + target;
  const log = [
    line(
      'plan',
      'Check the version change, merged PR and validation attempt',
      'PR #4, run 11, attempt 2, artifact 20',
    ),
    line(
      job.name,
      prepare,
      'Verified PR artifact 20 from run 11 attempt 2 for ' +
        pkg +
        ' at ' +
        merge +
        ' with ' +
        integrity,
    ),
    line(
      job.name,
      verify,
      'Registry identity and downloaded archive integrity verified for ' +
        pkg +
        '.',
    ),
  ].join('\r\n');
  const inspection = line(
    'package',
    'Pack and inspect',
    'Inspected ' + pkg + ' at ' + testMerge + ' with ' + integrity,
  );
  const validation = {
    id: 11,
    run_attempt: 2,
    path: '.github/workflows/node.yml',
    event: 'pull_request',
    display_title: 'Validate PR 4',
    head_sha: head,
    status: 'completed',
    conclusion: 'success',
    html_url: 'https://github.com/' + repo + '/actions/runs/11',
  };
  const io = {
    pr,
    log,
    inspection,
    validation,
    run,
    annotation: {
      sha: head,
      object: { type: 'commit', sha: merge },
      tag: 'conventions-v1.1.0',
      message: 'Integrity: ' + integrity,
    },
    now: () => 0,
    wait: () => {
      throw Error('unrelated run');
    },
    root: '/repo',
    node: '24',
    pnpm: () => '12',
    read: (p) => (p === '.nvmrc' ? '24' : JSON.stringify(manifest)),
    version: target,
    git: ([command, path]) => {
      if (command === 'remote') return origin;
      if (command === 'rev-parse')
        return path === '--show-toplevel' ? '/repo' : base;
      if (command === 'show')
        return JSON.stringify({
          ...manifest,
          version: path.startsWith(merge) ? io.version : manifest.version,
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
      if (cmd === 'run' && rest.includes('--log')) {
        if (rest[0] === '11') {
          assert.equal(rest[2], '2');
          return io.inspection;
        }
        return io.log;
      }
      if (cmd === 'api' && arg.includes('/actions/')) {
        assert.ok(arg.endsWith('/runs/11/attempts/2'));
        return JSON.stringify(io.validation);
      }
      if (cmd === 'run') return JSON.stringify(arg === 'list' ? [run] : run);
      if (cmd === 'api')
        return JSON.stringify(
          arg.includes('/ref/')
            ? { object: { type: 'tag', sha: head } }
            : io.annotation,
        );
      throw Error(cmd);
    },
  };

  return io;
}

test('delivery requires the requested revision, version and successful workflow', async () => {
  await assert.rejects(outcome(release.slice(0, -1), fixture()), /VERSION/);
  await assert.rejects(
    outcome(['4', base, head, '1.1.1'], fixture()),
    /Expected release/,
  );
  for (const mutate of [
    (io) => (io.pr.state = 'CLOSED'),
    (io) => (io.pr.headRefOid = base),
    (io) => (io.run.jobs[0].conclusion = 'failure'),
    (io) => (io.run.headSha = head),
    (io) => (io.run.conclusion = 'cancelled'),
    (io) => delete io.run.attempt,
    (io) => io.run.jobs.pop(),
    (io) => (io.version = '1.0.0'),
  ]) {
    const io = fixture();
    mutate(io);
    await assert.rejects(() => outcome(release, io));
  }
});
test('delivery links different PR and final merge SHAs through the exact attempt and artifact', async () => {
  const io = fixture();
  const result = await outcome(release, io);
  assert.equal(result.npm, 'success');
  assert.equal(result.merge, merge);
  assert.deepEqual(result.validation, {
    run: 11,
    attempt: 2,
    testMerge,
    url: io.validation.html_url,
  });
  assert.equal(result.artifactId, 20);
  assert.equal(result.integrity, integrity);
  assert.equal(result.tag, 'conventions-v1.1.0');
});
test('missing or inconsistent release evidence blocks success even on green runs', async () => {
  for (const mutate of [
    (io) => (io.run.jobs[1].conclusion = 'failure'),
    (io) => io.run.jobs[1].steps.pop(),
    (io) => (io.log = io.log.replace('PR #4', 'PR #5')),
    (io) => (io.log = io.log.replace('artifact 20', 'artifact 21')),
    (io) => (io.log = io.log.replace('attempt 2', 'attempt 3')),
    (io) => (io.log = io.log.replace('run 11', 'run 12')),
    (io) => (io.log = io.log.replace('Registry identity', 'missing')),
    (io) => (io.log = io.log.replace(merge, head)),
    (io) => (io.log += '\n' + io.log),
    (io) => (io.inspection = ''),
    (io) =>
      (io.inspection = io.inspection.replace(
        integrity,
        'sha512-' + 'B'.repeat(86) + '==',
      )),
    (io) => (io.validation.run_attempt = 1),
    (io) => (io.validation.head_sha = base),
    (io) => (io.validation.conclusion = 'failure'),
    (io) => (io.validation.path = 'unrelated'),
    (io) => (io.validation.display_title = 'Validate PR 3'),
    (io) => (io.annotation.sha = base),
    (io) => (io.annotation.object.sha = base),
    (io) => (io.annotation.message = 'Integrity: mismatched'),
  ]) {
    const io = fixture();
    mutate(io);
    await assert.rejects(outcome(release, io));
  }
});

const apply = ['apply', 'topic', ...release];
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
    installed: '1.0.0',
    installs: [],
    ...patch,
  };
  io.host = {
    path: '/bin',
    executable: (file) => file,
    version: () => state.installed,
    pnpm([operation, , spec]) {
      if (operation === 'bin') return '/bin';
      if (operation === 'list')
        return JSON.stringify([
          {
            dependencies: {
              '@devel-solid/conventions': { version: state.installed },
            },
          },
        ]);
      assert.equal(operation, 'add');
      state.installs.push(spec);
      if (state.installError) throw Error('installation failed');
      state.installed = target;
    },
  };
  io.gh = (command) => {
    if (
      command[0] === 'api' &&
      (command.includes('--paginate') || command[1].includes('/branches/'))
    )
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

test('cleanup preview is read-only and application uses a fast-forward and exact deletion lease', async () => {
  const { io, state } = checkout();
  assert.equal(
    (await cleanup(['plan', ...apply.slice(1)], io)).remote,
    'pending',
  );
  assert.deepEqual(state.writes, []);
  assert.deepEqual(state.installs, []);
  const result = await cleanup(apply, io);
  assert.equal(result.host.status, 'updated');
  assert.equal(result.host.observed, target);
  assert.deepEqual(state.installs, ['@devel-solid/conventions@' + target]);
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
test('cleanup preserves branches when ownership, use, ancestry or protection conflicts', async () => {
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
    await assert.rejects(() => cleanup(apply, io));
    assert.deepEqual(state.writes, []);
  }
  const { io, state } = checkout({ fail: 'merge' });
  await assert.rejects(() => cleanup(apply, io), /Failed merge/);
  assert.deepEqual(state.writes, [['switch', 'main']]);
  await assert.rejects(
    () => cleanup(['apply', 'wrong', ...release], io),
    /dedicated/,
  );
});

test('a lookup failure never means remote absence', async () => {
  const { io, state } = checkout({ lookupError: true });
  await assert.rejects(() => cleanup(apply, io), /lookup failed/);
  assert.deepEqual(state.writes, []);
});
test('cleanup reports partial results and resumes after the last confirmed effect', async () => {
  const { io, state } = checkout({ localError: true });
  await assert.rejects(
    () => cleanup(apply, io),
    (e) => {
      const partial = JSON.parse(e.message);
      return partial.remote === 'removed' && partial.local === 'pending';
    },
  );
  state.localError = false;
  state.writes = [];
  assert.equal((await cleanup(apply, io)).remote, 'absent');
  assert.deepEqual(state.writes, [['branch', '-d', '--', 'topic']]);
  state.writes = [];
  assert.equal((await cleanup(apply, io)).local, 'absent');
  assert.deepEqual(state.writes, []);
});
test('remote failure retains local branch and a remote-only retry never deletes locally', async () => {
  const { io, state } = checkout({ fail: 'push' });
  await assert.rejects(() => cleanup(apply, io), /Failed push/);
  assert.equal(state.local, head);
  const retry = checkout({ current: 'main', main: merge, local: '' });
  assert.equal((await cleanup(apply, retry.io)).local, 'absent');
  assert.deepEqual(
    retry.state.writes.map(([op]) => op),
    ['push'],
  );
});

test('each operation verifies once, then checks fresh branch state without local npm queries', async () => {
  const { io, state } = checkout();
  const calls = [];
  const gh = io.gh;
  io.gh = (a) => {
    calls.push(a.join(' '));
    return gh(a);
  };
  io.pnpm = (a) => {
    assert.deepEqual(a, ['--version']);
    return '12';
  };
  const result = await cleanup(apply, io);
  assert.equal(result.npm, 'success');
  assert.equal(calls.filter((c) => c.startsWith('pr view')).length, 1);
  assert.equal(calls.filter((c) => c.startsWith('run list')).length, 1);
  assert.equal(calls.filter((c) => c.includes('--log')).length, 2);
  assert.equal(calls.filter((c) => c.includes('--paginate')).length, 3);
  assert.equal(state.local, '');
  assert.equal(state.remote, '');
  await cleanup(apply, io);
  assert.equal(calls.filter((c) => c.startsWith('pr view')).length, 2);
});
test('new work and incomplete publication evidence prevent deletion', async () => {
  for (const problem of ['new commit', 'missing proof', 'default changed']) {
    const { io, state } = checkout();
    const gh = io.gh;
    io.gh = (a) => {
      if (
        problem === 'new commit' &&
        a.includes('--paginate') &&
        state.current === 'main'
      )
        state.remote = base;
      if (problem === 'default changed' && a.at(-1) === 'defaultBranchRef')
        state.defaultBranch = 'topic';
      return gh(a);
    };
    if (problem === 'missing proof') io.inspection = '';
    await assert.rejects(
      cleanup(apply, io),
      /moved|unique evidence|Default branch/,
    );
    assert.ok(state.writes.every(([op]) => ['merge', 'switch'].includes(op)));
    if (problem === 'missing proof') assert.deepEqual(state.installs, []);
    assert.equal(state.local, head);
    assert.ok(state.remote);
  }
});

test('cleanup stops before writes if the target is missing or publication was skipped', async () => {
  const { io, state } = checkout();
  await assert.rejects(cleanup(apply.slice(0, -1), io), /VERSION/);
  io.run.jobs[1].conclusion = 'skipped';
  await assert.rejects(cleanup(apply, io), /Publish to npm success/);
  assert.deepEqual(state.writes, []);
  assert.deepEqual(state.installs, []);
});

test('a local installation failure preserves npm success and safe branch cleanup', async () => {
  const { io, state } = checkout({ installError: true });
  await assert.rejects(cleanup(apply, io), (error) => {
    const result = JSON.parse(error.message);
    assert.equal(result.npm, 'success');
    assert.equal(result.host.status, 'failed');
    assert.equal(result.host.reason, 'installation failed');
    assert.equal(result.remote, 'removed');
    assert.equal(result.local, 'removed');
    return true;
  });
  assert.equal(state.main, merge);
});

test('branch protection blocks deletion independently of the verified CLI update', async () => {
  const { io, state } = checkout({ protected: true });
  await assert.rejects(cleanup(apply, io), (error) => {
    const result = JSON.parse(error.message);
    assert.equal(result.host.status, 'updated');
    assert.match(result.reason, /protected/);
    return true;
  });
  assert.deepEqual(state.writes, []);
  assert.equal(state.installed, target);
});

test('host recovery rechecks the original delivery without repeating remote work or cleanup', async () => {
  for (const protectedBranch of [false, true]) {
    const { io, state } = checkout({
      protected: protectedBranch,
      installError: true,
    });
    await assert.rejects(cleanup(apply, io), /installation failed/);
    assert.equal(state.local, protectedBranch ? head : '');
    assert.equal(state.remote, protectedBranch ? head : '');
    state.installError = false;
    state.writes = [];
    state.installs = [];
    const gh = io.gh;
    io.gh = (args) => {
      const [cmd, action] = args;
      if (cmd === 'api') {
        assert.ok(!args.includes('--paginate') && !args.includes('--method'));
        assert.match(action, /\/(actions\/runs|git\/ref|git\/tags)\//);
      } else {
        assert.ok(
          [
            'auth status',
            'repo view',
            'pr view',
            'run list',
            'run view',
          ].includes(cmd + ' ' + action),
        );
      }
      return gh(args);
    };
    io.pnpm = (args) => {
      assert.deepEqual(args, ['--version']);
      return '12';
    };
    const retry = ['host', ...release];
    await assert.rejects(
      cleanup(['host', ...release.slice(0, -1), '2.0.0'], io),
      /Expected release/,
    );
    assert.deepEqual(state.installs, []);
    const result = await cleanup(retry, io);
    assert.equal(result.host.status, 'updated');
    assert.equal(result.version, target);
    assert.equal(result.npm, 'success');
    assert.equal((await cleanup(retry, io)).host.status, 'current');
    assert.deepEqual(state.installs, ['@devel-solid/conventions@' + target]);
    assert.deepEqual(state.writes, []);
  }
});
