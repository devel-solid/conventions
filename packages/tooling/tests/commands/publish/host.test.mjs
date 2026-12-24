import assert from 'node:assert/strict';
import test from 'node:test';
import { publisher, createRelease } from './tools.mjs';
import { hostResponses, opened, writes, update } from './delivery.mjs';

test('retry the verified host update without repeating branch cleanup', (t) => {
  const release = createRelease();
  const { root, invoke } = publisher(t);
  const responses = hostResponses(root);
  const { calls, result } = invoke('tooling-publish-host', release, responses);
  assert.equal(result.host.status, 'updated');
  assert.ok(calls.includes(update));
  assert.deepEqual(writes(calls), []);
  assert.ok(!calls.some((c) => c.startsWith(opened)));
  const failed = invoke(
    'tooling-publish-host',
    [...release.slice(0, -1), '2.0.0'],
    responses,
    /Expected release/,
  );
  assert.ok(!failed.calls.includes(update));
});
