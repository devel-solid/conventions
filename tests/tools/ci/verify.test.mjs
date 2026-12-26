import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workflow, url, name, version, prior } from './workflow.mjs';

test('verification retries only transient reads, checks metadata and downloads exact bytes', (t) => {
  const { invoke, pkg, integrity, registry } = workflow(t);
  const tarball = url + 'fixture.tgz';
  const {
    license,
    publishConfig: { bin },
  } = pkg;
  const metadata = {
    name,
    version,
    license,
    bin,
    dist: { integrity, tarball },
  };
  const view = ['fetch', url + '@devel-solid%2fconventions'];
  function verify(data = {}, failure = false, changes = {}) {
    const versions = {
      ...registry.versions,
      [version]: { ...metadata, ...changes },
    };
    const input = { registry: { ...registry, versions }, ...data };
    return invoke('verify', { data: input, args: ['--registry-only'] }, failure)
      .calls;
  }
  const get = ['fetch', tarball],
    wait = ['wait', 10000];
  assert.deepEqual(verify(), [view, get]);
  for (const publishConfig of [
    undefined,
    {},
    { bin: pkg.bin },
    { bin: { conventions: '' } },
  ]) {
    const result = invoke(
      'verify',
      { manifest: { ...pkg, publishConfig }, args: ['--registry-only'] },
      true,
    );
    assert.match(result.stderr, /published CLI executable/);
    assert.deepEqual(result.calls, []);
  }
  const delayed = [view, wait, view, get, wait, view, get];
  for (const code of [404, 503, 429, 'ETIMEDOUT'])
    assert.deepEqual(verify({ errors: [code], statuses: [404] }), delayed);
  const errors = Array(6).fill(404);
  for (const data of [{ errors }, { registry }])
    assert.deepEqual(
      verify(data, true),
      errors.flatMap((_, i) => (i ? [wait, view] : [view])),
    );
  for (const code of [302, 403, 401, 'ENOENT'])
    assert.deepEqual(verify({ errors: [code] }, true), [view]);
  for (const changes of [
    { name: 'other' },
    { version: prior },
    { license: 'other' },
    { bin: {} },
    { bin: pkg.bin },
    { bin: { ...bin, extra: 'extra.js' } },
    { dist: { integrity: 'other', tarball } },
    { dist: { integrity, tarball: 'https://example.org/file.tgz' } },
  ])
    assert.deepEqual(verify({}, true, changes), [view]);
  assert.deepEqual(verify({ archive: 'corrupt' }, true), [view, get]);
  for (const code of [302, 403])
    assert.deepEqual(verify({ statuses: [code] }, true), [view, get]);
});

test('publication verifies the remote tag after the npm bytes and cannot skip it', (t) => {
  const { invoke, evidence, tagged, mismatchedTag, integrity, registry, pkg } =
    workflow(t);
  const env = {
    GITHUB_ACTIONS: 'true',
    RELEASE_EVIDENCE: JSON.stringify(evidence),
  };
  registry.versions[version] = {
    name,
    version,
    license: pkg.license,
    bin: pkg.publishConfig.bin,
    dist: { integrity, tarball: url + 'fixture.tgz' },
  };
  const { calls } = invoke('verify', { env, data: { registry, ...tagged } });
  assert.equal(calls[1][1], url + 'fixture.tgz');
  assert.ok(
    calls.slice(2).some(([tool, cmd]) => tool === 'git' && cmd === 'cat-file'),
  );
  for (const tag of [{}, mismatchedTag])
    invoke('verify', { env, data: { registry, ...tag } }, true);
  invoke(
    'verify',
    { env: { GITHUB_ACTIONS: 'true' }, data: { registry, ...tagged } },
    true,
  );
  const blocked = invoke(
    'verify',
    { env, args: ['--registry-only'], data: { registry } },
    true,
  );
  assert.match(blocked.stderr, /CI requires remote tag verification/);
  assert.deepEqual(blocked.calls, []);
});
