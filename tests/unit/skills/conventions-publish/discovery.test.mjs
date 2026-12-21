import test from 'node:test';
import assert from 'node:assert/strict';
import {
  discoverCheck,
  discoverPush,
  required,
  watchChecks,
  followPush,
} from '../../../../.agents/skills/conventions-publish/scripts/discovery.mjs';

const base = 'a'.repeat(40),
  head = 'b'.repeat(40);
const check = {
  name: required,
  detailsUrl: 'https://github.com/devel-solid/conventions/actions/runs/7/job/4',
};
const pr = {
  number: 5,
  state: 'OPEN',
  isCrossRepository: false,
  baseRefName: 'main',
  baseRefOid: base,
  headRefOid: head,
  statusCheckRollup: [check],
};
const run = {
  databaseId: 42,
  attempt: 1,
  event: 'push',
  headBranch: 'main',
  headSha: head,
  status: 'in_progress',
};
function fixture(...responses) {
  let time = 0;
  const waits = [],
    calls = [];
  return {
    calls,
    waits,
    now: () => time,
    wait: (ms) => {
      waits.push(ms);
      time += ms;
    },
    gh(args, opts) {
      calls.push(args);
      if (opts?.timeout) assert.ok(opts.timeout <= 120000);
      const value = responses.length > 1 ? responses.shift() : responses[0];
      if (value instanceof Error) throw value;
      return JSON.stringify(value);
    },
  };
}
test('discovery waits through registration delays and ignores unrelated revisions', async () => {
  const io = fixture({ ...pr, statusCheckRollup: [] }, pr);
  assert.deepEqual(await discoverCheck(io, '5', base, head), check);
  assert.deepEqual(io.waits, [2000]);
  const push = fixture(
    [],
    Object.assign(Error('timeout'), { retryable: true }),
    [{ ...run, headSha: base }],
    [run],
  );
  assert.deepEqual(await discoverPush(push, head), run);
  assert.deepEqual(push.waits, [2000, 4000, 8000]);
});
test('discovery bounds registration time and stops immediately on conflicts or access failure', async () => {
  const io = fixture([]);
  await assert.rejects(discoverPush(io, head), /Resume discovery/);
  assert.equal(io.now(), 120000);
  assert.equal(Math.max(...io.waits), 15000);
  for (const data of [Error('denied'), [run, run]]) {
    const bad = fixture(data);
    await assert.rejects(discoverPush(bad, head), /denied|Ambiguous/);
    assert.equal(bad.calls.length, 1);
  }
  for (const patch of [
    { state: 'CLOSED' },
    { baseRefOid: head },
    { headRefOid: base },
    { statusCheckRollup: [check, check] },
  ]) {
    const bad = fixture({ ...pr, ...patch });
    await assert.rejects(
      discoverCheck(bad, '5', base, head),
      /closed|Ambiguous/,
    );
    assert.equal(bad.calls.length, 1);
  }
});

test('only registered checks are watched and failure blocks continuation', async () => {
  const io = fixture({ ...pr, statusCheckRollup: [] }, pr, 'pass');
  await watchChecks(io, '5', base, head);
  assert.deepEqual(io.calls.at(-1), [
    'pr',
    'checks',
    '5',
    '--required',
    '--watch',
  ]);
  await assert.rejects(
    watchChecks(fixture(pr, Error()), '5', base, head),
    /monitoring stopped/,
  );
});
test('watching a slow push reconciles disconnection on the same attempt without registry reads or reruns', async () => {
  const done = { ...run, status: 'completed', conclusion: 'success' };
  const io = fixture([run], Error('lost'), run, 'finished', done);
  assert.deepEqual(await followPush(io, head), done);
  assert.deepEqual(
    io.calls.map((a) => a.slice(0, 2).join(' ')),
    ['run list', 'run watch', 'run view', 'run watch', 'run view'],
  );
  const completed = fixture([done], done);
  await followPush(completed, head);
  assert.equal(completed.calls.length, 2);
  for (const patch of [
    { attempt: 2 },
    { headSha: base },
    { databaseId: 77 },
    { conclusion: 'failure' },
    { conclusion: 'cancelled' },
  ]) {
    await assert.rejects(
      followPush(fixture([run], Error(), { ...done, ...patch }), head),
      /changed|ended/,
    );
  }
  await assert.rejects(
    followPush(fixture([run], Error(), run, Error(), run), head),
    /pending/,
  );
});
