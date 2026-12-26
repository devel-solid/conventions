import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discover } from '../../../tooling/utils/preflight.mjs';

test('discovery retries transient reads with bounded backoff and a two minute deadline', async () => {
  const waits = [];
  let elapsed = 0;
  const io = {
    now: () => elapsed,
    wait(ms) {
      waits.push(ms);
      elapsed += ms;
    },
  };
  const read = (remaining) => {
    assert.equal(remaining, 120000 - elapsed);
    if (elapsed === 2000) throw Object.assign(Error(), { retryable: true });
  };
  await assert.rejects(discover(io, 'push', read), /Resume discovery/);
  assert.deepEqual(waits.slice(0, 3), [2000, 4000, 8000]);
  assert.equal(Math.max(...waits), 15000);
  assert.equal(elapsed, 120000);
});
