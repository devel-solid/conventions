import assert from 'node:assert/strict';
import test from 'node:test';
import { prePush } from '../../../scripts/pre-push.mjs';

const base = 'a'.repeat(40),
  tree = 'b'.repeat(40),
  head = 'c'.repeat(40);
const ref = 'refs/heads/topic';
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
  const origin = 'git@example.com:org/project.git';
  const checked = { root: '/repo', ref, destination: origin, tree };
  const values = {
    'rev-parse --show-toplevel': checked.root,
    'symbolic-ref HEAD': ref,
    'remote get-url --push --all origin': origin,
    'rev-parse HEAD': head,
    ['rev-parse ' + head + '^{tree}']: tree,
    'status --porcelain --untracked-files=all': '',
  };
  const io = { git: (args) => values[args.join(' ')] };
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
