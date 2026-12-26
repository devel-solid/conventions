import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  verifyRegistryPackage,
  publishedIntegrity,
  registrySummary,
} from '../../../scripts/utils/registry.mjs';
import { integrityOf } from '../../../scripts/utils/release.mjs';

const name = '@devel-solid/conventions';
const version = '1.0.0';
const integrity = integrityOf('archive');

function view(spec, response) {
  return (args) => {
    assert.deepEqual(args.slice(0, 2), ['view', spec]);
    assert.deepEqual(args.slice(-3), [
      '--json',
      '--registry',
      'https://registry.npmjs.org/',
    ]);
    return JSON.stringify(response);
  };
}

test('registry summary requires a consistent latest version and its integrity', () => {
  const data = {
    name,
    version,
    versions: [version],
    'dist-tags': { latest: version },
  };
  for (const fields of [
    { 'dist.integrity': integrity },
    { dist: { integrity } },
  ]) {
    const response = { ...data, ...fields };
    assert.deepEqual(registrySummary(view(name, response)), {
      data: response,
      latest: version,
      integrity,
    });
  }
  for (const patch of [
    { name: 'other' },
    { version: '1.0.1' },
    { versions: [] },
    { 'dist.integrity': 'bad' },
  ])
    assert.throws(() =>
      registrySummary(
        view(name, { ...data, 'dist.integrity': integrity, ...patch }),
      ),
    );
});

test('version-specific reads require the requested version and a valid digest', () => {
  const response = { name, version, dist: { integrity } };
  const read = (patch) =>
    publishedIntegrity(
      view(name + '@' + version, { ...response, ...patch }),
      version,
    );
  assert.equal(read({}), integrity);
  for (const patch of [{ name: 'other' }, { version: '1.0.1' }, { dist: {} }])
    assert.throws(() => read(patch));
});

test('registry verification binds the published executable, metadata, latest and archive to the candidate', async () => {
  const bin = { conventions: 'dist/cli.js' };
  const pkg = {
    name,
    version,
    license: 'MIT',
    bin: { conventions: 'src/cli.mjs' },
    publishConfig: { bin },
  };
  const tarball = 'https://registry.npmjs.org/file.tgz';
  const metadata = {
    name,
    version,
    license: pkg.license,
    bin,
    dist: { integrity, tarball },
  };
  const endpoint = 'https://registry.npmjs.org/@devel-solid%2fconventions';
  const calls = [];
  function verify({
    candidate = pkg,
    changes,
    registry,
    archive = 'archive',
  } = {}) {
    calls.length = 0;
    return verifyRegistryPackage(candidate, integrity, async (url, options) => {
      calls.push(url);
      assert.equal(options.redirect, 'error');
      assert.equal(options.cache, 'no-store');
      assert.ok(options.signal instanceof AbortSignal);
      if (url === tarball) return new Response(archive);
      assert.equal(url, endpoint);
      return Response.json({
        name,
        versions: { [version]: { ...metadata, ...changes } },
        'dist-tags': { latest: version },
        ...registry,
      });
    });
  }
  assert.deepEqual(await verify(), Buffer.from('archive'));
  assert.deepEqual(calls, [endpoint, tarball]);
  for (const publishConfig of [
    undefined,
    {},
    { bin: pkg.bin },
    { bin: { conventions: '' } },
    { bin: { ...bin, extra: 'extra.js' } },
  ]) {
    await assert.rejects(
      verify({ candidate: { ...pkg, publishConfig } }),
      /published CLI executable/,
    );
    assert.deepEqual(calls, []);
  }
  for (const changes of [
    { name: 'other' },
    { version: '0.9.0' },
    { license: 'other' },
    { bin: {} },
    { bin: pkg.bin },
    { bin: { ...bin, extra: 'extra.js' } },
    { dist: { integrity: 'other', tarball } },
    { dist: { integrity, tarball: 'https://example.org/file.tgz' } },
  ]) {
    await assert.rejects(
      verify({ changes }),
      /Registry differs|Registry executable|Registry integrity|Unexpected registry/,
    );
    assert.deepEqual(calls, [endpoint]);
  }
  for (const registry of [
    { versions: {} },
    ...[undefined, {}, { latest: '0.9.0' }].map((tags) => ({
      'dist-tags': tags,
    })),
  ]) {
    await assert.rejects(verify({ registry }), { retryable: true });
    assert.deepEqual(calls, [endpoint]);
  }
  await assert.rejects(
    verify({ archive: 'changed' }),
    /Downloaded archive integrity/,
  );
  assert.deepEqual(calls, [endpoint, tarball]);
});
