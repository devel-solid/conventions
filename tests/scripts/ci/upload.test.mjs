import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workflow, archive } from './workflow.mjs';

test('upload never rebuilds and distinguishes rejection from uncertain outcomes', (t) => {
  const { invoke, write } = workflow(t);
  const file = write('release.tgz', archive);
  function upload(status, stderr, allowed = 'true', failure = false) {
    const env = { UPLOAD_ALLOWED: allowed, RELEASE_ARCHIVE: file };
    const data = { publish: { status, stdout: '', stderr } };
    const result = invoke('ci:upload', { env, data }, failure);
    const calls = result.calls.filter(([tool]) => tool === 'pnpm');
    assert.equal(calls.length, allowed === 'true' ? 1 : 0);
    if (calls.length)
      assert.deepEqual(calls[0], [
        'pnpm',
        'publish',
        file,
        '--access',
        'public',
        '--ignore-scripts',
        '--no-git-checks',
        '--publish-wait-timeout',
        '300000',
      ]);
    return result;
  }
  assert.match(upload(1, '', 'false').stdout, /Read-only/);
  assert.equal(upload(0, '').output, '');
  const timeout = 'ERR_PNPM_PUBLISH_AVAILABILITY_TIMEOUT';
  assert.match(upload(1, timeout).stderr, /accepted/);
  assert.equal(
    upload(1, 'PUT registry - 403 Forbidden', 'true', true).output,
    'rejected=true',
  );
  for (const [status, log] of [
    [1, timeout + '_OTHER'],
    [1, 'GET registry - 403 Forbidden'],
    [1, 'E403'],
    [1, 'ERR_PNPM_PUBLISH_AVAILABILITY_CHECK_FAILED'],
    [1, 'ERR_PNPM_PUBLISH_AVAILABILITY_CHECK_FAILED\nPUT registry - 403'],
    [1, 'PUT registry - 201\nPUT registry - 403 Forbidden'],
    [1, 'PUT registry - 500 after 403 ms'],
    [1, ''],
    [null, timeout],
    [null, 'PUT registry - 403 Forbidden'],
    [null, 'connection reset'],
  ]) {
    const result = upload(status, log);
    assert.match(result.stderr, /unknown/);
    assert.equal(result.output, '');
  }
  write('release.tgz', 'changed');
  const result = invoke(
    'ci:upload',
    { env: { UPLOAD_ALLOWED: 'true', RELEASE_ARCHIVE: file } },
    true,
  );
  assert.ok(result.calls.every(([command]) => command !== 'pnpm'));
});
