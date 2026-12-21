import assert from 'node:assert/strict';
import test from 'node:test';
import { origin } from '../../../../.agents/skills/conventions-publish/scripts/tools.mjs';
import {
  validate,
  push,
  snapshot,
} from '../../../../.agents/skills/conventions-publish/scripts/validate.mjs';
import { prePush } from '../../../../scripts/pre-push.mjs';

const base = 'a'.repeat(40),
  tree = 'b'.repeat(40),
  head = 'c'.repeat(40);
const pkg = JSON.stringify({
  name: '@devel-solid/conventions',
  version: '1.0.1',
  bin: { conventions: 'dist/cli.js' },
  engines: { pnpm: '12' },
});
const target = '1.1.0';
const candidatePkg = JSON.stringify({ ...JSON.parse(pkg), version: target });
function fixture() {
  const calls = [];
  return {
    calls,
    root: '/repo',
    node: '24',
    read: (path) => (path === '.nvmrc' ? '24' : pkg),
    fs: {
      lstatSync: () => ({ isFile: () => true }),
      readFileSync: () => candidatePkg,
    },
    git: (args) =>
      args[0] === 'show'
        ? args[1].startsWith(head)
          ? candidatePkg
          : pkg
        : args[0] === 'remote'
          ? origin
          : '/repo',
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
    const result = validate([mode, base, target], io);
    assert.deepEqual(io.calls, expected);
    assert.equal(result.receipt, mode === 'check' ? 'ref' : undefined);
  }
});
test('failures and concurrent edits never issue push evidence', () => {
  const io = fixture();
  let count = 0;
  io.snapshot = () => ({ tree: ++count === 1 ? tree : head });
  assert.throws(() => validate(['check', base, target], io), /changed/);
  const run = io.pnpm;
  io.pnpm = (args) => {
    if (args[1] === 'check') throw new Error('check failed');
    return run(args);
  };
  assert.throws(() => validate(['check', base, target], io), /check failed/);
  assert.ok(!io.calls.includes('issue'));
});

const ref = 'refs/heads/topic';
const checked = {
  root: '/repo',
  ref,
  destination: origin,
  tree,
  start: base,
  base,
  target,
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
const update = [ref, head, ref, base].join(' ') + '\n';
test('a prepared release runs one check through the matching hook', () => {
  const io = prepared();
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
  io.snapshot = () => ({
    root: io.root,
    ref,
    destination: origin,
    tree,
    start: base,
  });
  io.issue = store.issue;
  const git = io.git;
  io.git = (args, options) => {
    if (args[0] !== 'push') return git(args, options);
    io.calls.push('push');
    prePush(update, ['origin', origin], options.env.CONVENTIONS_PUSH, {
      git,
      take: store.take,
      check: () => io.pnpm(['run', 'check']),
    });
    assert.equal(receipts.size, 0);
  };
  const candidate = validate(['check', base, target], io);
  assert.deepEqual(receipts.get(candidate.receipt), checked);
  assert.deepEqual(io.calls, ['dogfood', 'check']);
  const result = push(candidate.receipt, head, io, store);
  assert.equal(result.version.after, candidate.version.after);
  assert.deepEqual(io.calls, ['dogfood', 'check', 'push']);
  assert.throws(() => push(candidate.receipt, head, io, store));
});

test('validation and push reject missing or conflicting targets before any writes', () => {
  for (const invalid of [undefined, '1.1.1']) {
    const io = prepared();
    const args = invalid ? ['check', base, invalid] : ['check', base];
    assert.throws(() => validate(args, io), /VERSION|Expected release/);
    const store = { take: () => ({ ...checked, target: invalid }) };
    assert.throws(
      () => push('id', head, io, store),
      /VERSION|Expected release/,
    );
    assert.deepEqual(io.calls, []);
  }
});
