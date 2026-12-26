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

function remoteArgs() {
  return ['origin', 'remote with spaces'];
}

test('hook forwards stdin and checks ordinary and mixed updates', (t) => {
  const { run } = fixture(t, { installed: false });
  const hook = (input, status = 0) =>
    run('./.githooks/pre-push', remoteArgs(), {
      input,
      commands: { 'pnpm tools repository check': status },
    });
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
      input.includes(update) ? 'pnpm tools repository check' : '',
    );
  }
  for (const input of [
    '\n',
    'invalid',
    update + 'broken',
    deletion + '\n',
    deletion.replace(head, '0'.repeat(40)),
    deletion.replace('(delete)', ref),
  ])
    assert.match(hook(input).stderr, /Invalid/);
  assert.equal(hook(update, 5).status, 5);
});

test('only pushes needing the gate fail on stale dependencies', (t) => {
  const { root, write, run } = fixture(t, { installed: false });
  write('mock-bin/.keep', '');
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
