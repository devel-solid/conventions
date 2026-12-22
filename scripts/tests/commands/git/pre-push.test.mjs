import assert from 'node:assert/strict';
import test from 'node:test';
import { symlinkSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';

const base = 'a'.repeat(40),
  head = 'c'.repeat(40);
const ref = 'refs/heads/topic';
const update = [ref, head, ref, base].join(' ') + '\n';
const deletion = ['(delete)', '0'.repeat(40), ref, head].join(' ') + '\n';
const remote = ['origin', 'remote with spaces'];

test('hook forwards stdin and checks ordinary and mixed updates', (t) => {
  const { run } = fixture(t);
  const hook = (input, status = 0) =>
    run('git:pre-push', remote, {
      hook: true,
      input,
      commands: { 'pnpm run dev:check': status },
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
      input.includes(update) ? 'pnpm run dev:check' : '',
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
  assert.notEqual(hook(update, 5).status, 0);
});

test('only pushes needing the gate fail on stale dependencies', (t) => {
  const { root, write, run } = fixture(t);
  write('pnpm-workspace.yaml', 'verifyDepsBeforeRun: error\n');
  write('tools/.keep', '');
  symlinkSync(root + '/bin/pnpm', root + '/tools/pnpm');
  symlinkSync(root + '/bin/node', root + '/tools/node');
  write(
    'scripts/commands/dev/check.mjs',
    "throw new Error('Gate should never start');",
  );
  const hook = (input) => run('git:pre-push', remote, { hook: true, input });
  for (const input of ['', deletion]) assert.equal(hook(input).status, 0);
  const result = hook(update);
  assert.notEqual(result.status, 0);
  assert.match(
    result.stderr + result.stdout,
    /ERR_PNPM_VERIFY_DEPS_BEFORE_RUN/,
  );
});
