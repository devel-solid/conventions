import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workflow, archive, name, version, url } from './workflow.mjs';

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
  const endpoint = url + '@devel-solid%2fconventions';
  const put = `PUT ${endpoint} - 403 Forbidden`;
  const identity = name + '@' + version;
  const target = `📦 ${identity} → ${url}`;
  const failure = `[ERR_PNPM_FAILED_TO_PUBLISH] Failed to publish package ${identity} (status 403 Forbidden)`;
  const denied = target + '\n' + failure;
  for (const log of [
    put,
    put.replace('%2f', '%2F').replace('403 Forbidden', '401 Unauthorized'),
    denied,
    denied.replace('403 Forbidden', '401 Unauthorized') + ': access denied',
  ])
    assert.equal(upload(1, log, 'true', true).output, 'rejected=true');
  for (const [status, log] of [
    [1, 'PUT registry - 403 Forbidden'],
    [1, put.replace(url, 'https://example.org/')],
    [1, put.replace('conventions', 'other')],
    [1, put.replace(endpoint, endpoint + '/extra')],
    [1, put.replace(endpoint, endpoint + '?query')],
    [1, put.replace('PUT', 'GET')],
    [1, put.replace('403', '500')],
    [1, put + '\n' + put],
    [1, put + ' PUT elsewhere - 201'],
    [1, failure],
    [1, denied.replace(url, 'https://example.org/')],
    [1, denied.replace(version, '1.0.0')],
    [1, target + '\n' + failure.replace(name, 'other')],
    [
      1,
      denied.replace('403 Forbidden', '500 Error') + ': (status 403 Forbidden)',
    ],
    [1, denied + '\n' + put],
    [1, 'ERR_PNPM_PUBLISH_AVAILABILITY_CHECK_FAILED\n' + put],
    [null, put],
    [1, timeout + '_OTHER'],
    [1, 'E403'],
    [1, 'ERR_PNPM_PUBLISH_AVAILABILITY_CHECK_FAILED'],
    [1, 'PUT registry - 500 after 403 ms'],
    [1, ''],
    [null, timeout],
    [null, 'connection reset'],
  ]) {
    const result = upload(status, log);
    assert.match(result.stderr, /unknown/);
    assert.equal(result.output, '');
  }
  const wrongRegistry = invoke(
    'ci:upload',
    {
      env: {
        UPLOAD_ALLOWED: 'true',
        RELEASE_ARCHIVE: file,
        PNPM_CONFIG_REGISTRY: 'https://example.org/',
      },
    },
    true,
  );
  assert.ok(wrongRegistry.calls.every(([command]) => command !== 'pnpm'));
  write('release.tgz', 'changed');
  const result = invoke(
    'ci:upload',
    { env: { UPLOAD_ALLOWED: 'true', RELEASE_ARCHIVE: file } },
    true,
  );
  assert.ok(result.calls.every(([command]) => command !== 'pnpm'));
});
