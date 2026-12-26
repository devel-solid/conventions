// Resource test: native Git pre-push hook
import assert from 'node:assert/strict';
import test from 'node:test';
import { symlinkSync } from 'node:fs';
import { fixture } from './fixture.mjs';

const base = 'a'.repeat(40),
  head = 'c'.repeat(40);
const ref = 'refs/heads/topic';
const update = [ref, head, ref, base].join(' ') + '\n';
const deletion = ['(delete)', '0'.repeat(40), ref, head].join(' ') + '\n';
const tree = 'd'.repeat(40);
const resolveTree = (revision) => `git rev-parse --verify ${revision}^{tree}`;
const status =
  'git --no-optional-locks status --porcelain=v1 --untracked-files=normal --ignore-submodules=none';
const check = 'pnpm dev:check';

function remoteArgs() {
  return ['origin', 'remote with spaces'];
}

function checkout(t) {
  const { run } = fixture(t, { installed: false });
  return (input, changes = {}) =>
    run('./.githooks/pre-push', remoteArgs(), {
      input,
      commands: {
        [resolveTree('HEAD')]: tree,
        [resolveTree(head)]: tree,
        [status]: '',
        [check]: 0,
        ...changes,
      },
    });
}

test('hook validates each distinct revision and runs the check once for matching trees', (t) => {
  const hook = checkout(t);
  const snapshot = [resolveTree('HEAD'), status];
  for (const input of [
    update,
    update + update,
    update + deletion,
    deletion + update,
    deletion + deletion,
    '',
  ]) {
    const result = hook(input);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.stdout.trim(),
      input.includes(update)
        ? [...snapshot, resolveTree(head), check, ...snapshot].join('\n')
        : '',
    );
  }
  const tag = 'refs/tags/example';
  const tagged = [tag, base, tag, '0'.repeat(40)].join(' ') + '\n';
  const result = hook(update + tagged, { [resolveTree(base)]: tree });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split('\n'), [
    ...snapshot,
    resolveTree(head),
    resolveTree(base),
    check,
    ...snapshot,
  ]);
  for (const other of ['b'.repeat(40), 128]) {
    const blocked = hook(update + tagged, { [resolveTree(base)]: other });
    assert.equal(blocked.status, other === 128 ? 128 : 1);
    assert.ok(blocked.stderr.includes(base));
    assert.ok(!blocked.stdout.includes(check));
  }
  assert.equal(hook(update, { [check]: 5 }).status, 5);
});

test('hook rejects malformed input before inspecting the checkout', (t) => {
  const hook = checkout(t);
  for (const input of [
    '\n',
    'invalid',
    update + 'broken',
    deletion + '\n',
    deletion.replace(head, '0'.repeat(40)),
    deletion.replace('(delete)', ref),
  ]) {
    const result = hook(input);
    assert.match(result.stderr, /Invalid/);
    assert.equal(result.stdout, '');
  }
});

test('hook blocks local changes before or during checks and detects a changed HEAD tree', (t) => {
  const hook = checkout(t);
  for (const change of [' M file', 'M  file', '?? new']) {
    const result = hook(update, { [status]: change });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /git status/u);
    assert.ok(!result.stdout.includes(check));
  }
  for (const changes of [
    { [status]: ['', ' M file'] },
    { [resolveTree('HEAD')]: [tree, 'b'.repeat(40)] },
  ]) {
    const result = hook(update, changes);
    assert.equal(result.status, 1);
    assert.ok(result.stdout.includes(check));
    assert.match(result.stderr, /git status|changed during validation/u);
  }
});

test('only pushes needing the gate fail on stale dependencies', (t) => {
  const { root, write, run } = fixture(t, { installed: false });
  write(
    'mock-bin/git',
    `#!/bin/sh
case "$1" in
  rev-parse) echo ${tree} ;;
  --no-optional-locks) exit 0 ;;
  *) exit 1 ;;
esac
`,
    0o755,
  );
  symlinkSync(root + '/bin/pnpm', root + '/mock-bin/pnpm');
  symlinkSync(root + '/bin/node', root + '/mock-bin/node');
  const hook = (input) =>
    run('./.githooks/pre-push', remoteArgs(), {
      input,
      env: { PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN: 'false' },
    });
  for (const input of ['', deletion]) assert.equal(hook(input).status, 0);
  const result = hook(update);
  assert.notEqual(result.status, 0);
  assert.match(
    result.stderr + result.stdout,
    /ERR_PNPM_VERIFY_DEPS_BEFORE_RUN/,
  );
});
