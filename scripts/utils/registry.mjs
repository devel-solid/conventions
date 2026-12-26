import assert from 'node:assert/strict';
import { PACKAGE_NAME, integrityOf, validateIntegrity } from './release.mjs';

export const NPM_REGISTRY = 'https://registry.npmjs.org/';
export const PACKAGE_URL = NPM_REGISTRY + PACKAGE_NAME.replace('/', '%2f');

async function registryRead(url, request) {
  assert.equal(
    new URL(url).origin,
    new URL(NPM_REGISTRY).origin,
    'Unexpected registry',
  );
  const response = await request(url, {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  if (response.ok) return response;
  await response.body?.cancel();
  const { status } = response;
  throw Object.assign(new Error(`Registry request failed (${status})`), {
    retryable: [404, 429].includes(status) || status >= 500,
  });
}

export async function registryState(request = fetch) {
  const response = await registryRead(PACKAGE_URL, request);
  const metadata = await response.json();
  assert.equal(metadata.name, PACKAGE_NAME);
  const { versions } = metadata;
  assert.ok(
    versions && typeof versions === 'object' && !Array.isArray(versions),
    'Missing registry versions',
  );
  return metadata;
}

export async function verifyRegistryPackage(pkg, integrity, request = fetch) {
  // Packing replaces the source launcher with the reviewed distribution.
  const bin = pkg.publishConfig?.bin;
  assert.ok(
    typeof bin?.conventions === 'string' &&
      bin.conventions &&
      Object.keys(bin).length === 1 &&
      bin.conventions !== pkg.bin?.conventions,
    'Missing or invalid published CLI executable',
  );
  const { versions, 'dist-tags': tags } = await registryState(request);
  if (!Object.hasOwn(versions, pkg.version))
    throw Object.assign(new Error('Version not visible in npm'), {
      retryable: true,
    });
  const published = versions[pkg.version];
  for (const field of ['name', 'version', 'license'])
    assert.equal(published[field], pkg[field], `Registry differs: ${field}`);
  assert.deepEqual(published.bin, bin, 'Registry executable differs');
  assert.equal(
    published.dist?.integrity,
    integrity,
    'Registry integrity differs',
  );
  if (tags?.latest !== pkg.version)
    throw Object.assign(
      new Error(`Expected npm latest to point to ${pkg.version}.`),
      { retryable: true },
    );
  const response = await registryRead(published.dist.tarball, request);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(
    integrityOf(bytes),
    integrity,
    'Downloaded archive integrity differs',
  );
  return bytes;
}

function view(pnpm, spec, fields = []) {
  const data = JSON.parse(
    pnpm(['view', spec, ...fields, '--json', '--registry', NPM_REGISTRY]),
  );
  assert.equal(data.name, PACKAGE_NAME);
  return data;
}

export function registrySummary(pnpm) {
  const data = view(pnpm, PACKAGE_NAME, [
    'name',
    'version',
    'versions',
    'dist-tags',
    'dist.integrity',
  ]);
  const latest = data['dist-tags']?.latest;
  const integrity = data['dist.integrity'] ?? data.dist?.integrity;
  assert.ok(
    data.version === latest &&
      Array.isArray(data.versions) &&
      data.versions.includes(latest),
    'Incomplete npm release metadata',
  );
  validateIntegrity(integrity);
  return { data, latest, integrity };
}

export function publishedIntegrity(pnpm, version) {
  const metadata = view(pnpm, PACKAGE_NAME + '@' + version);
  assert.equal(metadata.version, version);
  const integrity = metadata.dist?.integrity;
  validateIntegrity(integrity);
  return integrity;
}
