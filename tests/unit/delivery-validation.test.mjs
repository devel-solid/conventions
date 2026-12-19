import assert from 'node:assert/strict';
import test from 'node:test';
import { origin } from '../../.agents/skills/conventions-ci/scripts/tools.mjs';
import {
  validate,
  push,
  snapshot,
} from '../../.agents/skills/conventions-ci/scripts/validate.mjs';
import { evidence } from '../../scripts/push-evidence.mjs';
import { prePush } from '../../scripts/pre-push.mjs';

const base = 'a'.repeat(40),
  tree = 'b'.repeat(40),
  head = 'c'.repeat(40);
const pkg = JSON.stringify({
  name: '@devel-solid/conventions',
  version: '1.0.1',
  bin: { conventions: 'dist/cli.js' },
  engines: { pnpm: '12' },
});
function fixture() {
  const calls = [];
  return {
    calls,
    root: '/repo',
    node: '24',
    read: (path) => (path === '.nvmrc' ? '24' : pkg),
    fs: { lstatSync: () => ({ isFile: () => true }), readFileSync: () => pkg },
    git: (args) =>
      args[0] === 'show' ? pkg : args[0] === 'remote' ? origin : '/repo',
    pnpm: (args) => (args[0] === 'run' ? calls.push(args[1]) : '12'),
    snapshot: () => ({ tree }),
    issue: () => {
      calls.push('issue');
      return 'ref';
    },
  };
}
test('one combined check follows dogfood and only delivery receives evidence', () => {
  for (const [mode, expected] of [
    ['preview', []],
    ['local', ['dogfood', 'check']],
    ['check', ['dogfood', 'check', 'issue']],
  ]) {
    const io = fixture();
    const result = validate([mode, base], io);
    assert.deepEqual(io.calls, expected);
    assert.equal(result.receipt, mode === 'check' ? 'ref' : undefined);
  }
});
test('failures and concurrent edits never issue push evidence', () => {
  const io = fixture();
  let count = 0;
  io.snapshot = () => ({ tree: ++count === 1 ? tree : head });
  assert.throws(() => validate(['check', base], io), /changed/);
  const run = io.pnpm;
  io.pnpm = (args) => {
    if (args[1] === 'check') throw new Error('check failed');
    return run(args);
  };
  assert.throws(() => validate(['check', base], io), /check failed/);
  assert.ok(!io.calls.includes('issue'));
});

const ref = 'refs/heads/topic';
const checked = {
  root: '/repo',
  ref,
  destination: origin,
  tree,
  start: base,
  versions: [base],
};
test('candidate includes untracked work through a separate index and removes it on interruption', () => {
  for (const fail of [false, true]) {
    const calls = [];
    const disk = {
      mkdtempSync: () => '/private',
      rmSync: (path) => calls.push(path),
    };
    const git = (args, opts) => {
      if (opts) {
        assert.equal(opts.env.GIT_INDEX_FILE, '/private/index');
        calls.push(args.join(' '));
        if (fail && args[0] === 'add') throw new Error('interrupted');
        return tree;
      }
      return args[0] === 'symbolic-ref'
        ? ref
        : args[0] === 'remote'
          ? origin
          : base;
    };
    if (fail) assert.throws(() => snapshot({ git }, disk), /interrupted/);
    else assert.equal(snapshot({ git }, disk).tree, tree);
    assert.ok(calls.includes('add --all -- .'));
    assert.equal(calls.at(-1), '/private');
  }
});

function prepared(overrides = {}) {
  const io = fixture();
  const original = io.git;
  const values = {
    'symbolic-ref HEAD': ref,
    'rev-parse HEAD': head,
    ['rev-parse ' + head + '^{tree}']: tree,
    'status --porcelain --untracked-files=all': '',
    'rev-parse --git-path hooks': '.githooks',
    'ls-remote --exit-code origin refs/heads/main': base + '\trefs/heads/main',
    ...overrides,
  };
  io.fs.lstatSync = () => ({ isFile: () => true, isDirectory: () => true });
  io.fs.accessSync = () => {};
  io.git = (args, opts) => {
    if (args[0] === 'push') {
      io.calls.push(opts.env.CONVENTIONS_PUSH);
      return;
    }
    return values[args.join(' ')] ?? original(args);
  };
  return io;
}
test('final combined tree can span commits but push rejects drift and consumes evidence', () => {
  const store = {
    take: () => checked,
    issue: (data) => {
      assert.equal(data.head, head);
      return 'one-use';
    },
    discard: () => {},
  };
  const io = prepared();
  assert.equal(push('id', head, io, store).head, head);
  assert.deepEqual(io.calls, ['one-use']);
  for (const patch of [
    { 'rev-parse HEAD': base },
    { ['rev-parse ' + head + '^{tree}']: base },
    { 'symbolic-ref HEAD': 'refs/heads/other' },
    { 'remote get-url --push --all origin': 'other' },
    { 'status --porcelain --untracked-files=all': '?? extra' },
    { 'ls-remote --exit-code origin refs/heads/main': head },
  ]) {
    const bad = prepared(patch);
    assert.throws(() => push('id', head, bad, store));
    assert.deepEqual(bad.calls, []);
  }
});
test('private validation references are single-use, bounded and revocable', () => {
  let time = 0;
  const files = new Map();
  const store = evidence(
    () => '/git',
    {
      writeFileSync: (p, s) => files.set(p, s),
      readFileSync: (p) => files.get(p),
      lstatSync: (p) => {
        assert.ok(files.has(p));
        return {
          isFile: () => true,
          nlink: 1,
          uid: process.getuid(),
          mode: 0o600,
        };
      },
      unlinkSync: (p) => files.delete(p),
    },
    () => time,
  );
  const id = store.issue(checked);
  assert.equal(store.take(id).tree, tree);
  assert.throws(() => store.take(id));
  const stale = store.issue(checked);
  time += 900000;
  assert.throws(() => store.take(stale), /Expired/);
  const cancelled = store.issue(checked);
  store.discard(cancelled);
  assert.throws(() => store.take(cancelled));
  assert.throws(() => store.take('../anything'), /Invalid/);
});

const update = [ref, head, ref, base].join(' ') + '\n';
const deletion = ['(delete)', '0'.repeat(40), ref, head].join(' ') + '\n';
test('ordinary and mixed pushes run checks, only confirmed deletions are exempt', () => {
  let count = 0;
  const io = {
    check() {
      count++;
    },
  };
  for (const input of [
    update,
    update + deletion,
    deletion + update,
    deletion + deletion,
  ])
    prePush(input, [], undefined, io);
  assert.equal(count, 3);
  prePush('', [], undefined, io);
  assert.equal(count, 3);
  assert.throws(() => prePush('', [], 'ticket', io), /Invalid/);
  for (const input of [
    '\n',
    'invalid',
    update + 'broken',
    deletion.replace('(delete)', ref),
  ])
    assert.throws(() => prePush(input, [], undefined, io), /Invalid/);
  assert.throws(
    () =>
      prePush(update, [], undefined, {
        check() {
          throw new Error('failed');
        },
      }),
    /failed/,
  );
});
test('the hook accepts a single matching push once and rejects generic skip requests', () => {
  const io = prepared();
  let used = false;
  io.take = (id) => {
    assert.ok(id === 'ticket' && !used);
    used = true;
    return { ...checked, head };
  };
  const remote = ['origin', origin];
  prePush(update, remote, 'ticket', io);
  assert.throws(() => prePush(update, remote, 'ticket', io));
  for (const [input, destination, id] of [
    [update, remote, '1'],
    [update + deletion, remote, 'ticket'],
    [update, ['origin', 'other'], 'ticket'],
    [update.replace(head, tree), remote, 'ticket'],
    [update.replace(ref, 'refs/heads/other'), remote, 'ticket'],
  ]) {
    used = false;
    assert.throws(() => prePush(input, destination, id, io));
  }
});

test('integration and release each run one check through the matching hook', () => {
  for (const versions of [[base], [base, '1.1.0']]) {
    const io = prepared();
    const manifest =
      versions.length === 1 ? pkg : pkg.replace('1.0.1', versions[1]);
    const receipts = new Map();
    const store = {
      issue(data) {
        const id = data.head ? 'push' : 'check';
        receipts.set(id, data);
        return id;
      },
      take(id) {
        const data = receipts.get(id);
        assert.ok(receipts.delete(id));
        return data;
      },
      discard: (id) => receipts.delete(id),
    };
    io.fs.readFileSync = () => manifest;
    io.snapshot = () => checked;
    io.issue = store.issue;
    const git = io.git;
    io.git = (args, options) => {
      if (args[0] === 'show' && args[1] === head + ':package.json')
        return manifest;
      if (args[0] !== 'push') return git(args, options);
      io.calls.push('push');
      prePush(update, ['origin', origin], options.env.CONVENTIONS_PUSH, {
        git,
        take: store.take,
        check: () => io.pnpm(['run', 'check']),
      });
      assert.equal(receipts.size, 0);
    };
    const candidate = validate(['check', ...versions], io);
    assert.deepEqual(io.calls, ['dogfood', 'check']);
    const result = push(candidate.receipt, head, io, store);
    assert.equal(result.version.after, candidate.version.after);
    assert.deepEqual(io.calls, ['dogfood', 'check', 'push']);
    assert.throws(() => push(candidate.receipt, head, io, store));
  }
});
