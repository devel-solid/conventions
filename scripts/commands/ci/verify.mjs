import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { integrityOf } from '../../helpers/ci.mjs';
import { PACKAGE_NAME } from '../../../src/helpers/product.mjs';
import { components } from '../../helpers/release.mjs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const {
  PNPM_CONFIG_REGISTRY: registry,
  RELEASE_INTEGRITY: integrity,
  RELEASE_VERSION,
  GITHUB_STEP_SUMMARY,
} = process.env;
assert.equal(pkg.name, PACKAGE_NAME);
components(pkg.version);
assert.equal(pkg.version, RELEASE_VERSION);
assert.match(registry, /^https:\/\/[A-Za-z0-9./:-]+$/u);
assert.equal(new URL(registry).protocol, 'https:');
assert.match(integrity, /^sha512-[A-Za-z0-9+/]{86}==$/u);
for (let attempt = 1; ; attempt++) {
  try {
    const published = queryRegistry();
    for (const field of ['name', 'version', 'license'])
      assert.equal(published[field], pkg[field], `Registry differs: ${field}`);
    assert.deepEqual(published.bin, pkg.bin, 'Registry executable differs');
    assert.equal(
      published.dist?.integrity,
      integrity,
      'Registry integrity differs',
    );
    const archive = await download(published.dist.tarball);
    assert.equal(
      integrityOf(archive),
      integrity,
      'Downloaded archive integrity differs',
    );
    break;
  } catch (error) {
    if (!error.retryable || attempt >= 6) throw error;
    await setTimeout(10000);
  }
}
const message = `Registry identity and downloaded archive integrity verified for ${pkg.name}@${pkg.version}.`;
console.log(message);
if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `\n${message}\n`);

function unavailable(message, retryable) {
  const error = new Error(
    message + '. Verify the same version without publishing again.',
  );
  error.retryable = retryable;
  throw error;
}
function queryRegistry() {
  const target = `${pkg.name}@${pkg.version}`;
  const args = ['view', target, '--json', '--registry', registry];
  try {
    const output = execFileSync('pnpm', args, {
      encoding: 'utf8',
      timeout: 20000,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        PNPM_CONFIG_FETCH_RETRIES: '0',
        PNPM_CONFIG_FETCH_TIMEOUT: '15000',
      },
    });
    return JSON.parse(output);
  } catch (error) {
    let code;
    try {
      code = JSON.parse(String(error.stdout)).error?.code;
    } catch {}
    const retryable =
      /^ERR_PNPM_FETCH_(429|5\d\d)$/u.test(code) ||
      [
        'ETIMEDOUT',
        'ECONNRESET',
        'EAI_AGAIN',
        'E404',
        'ERR_PNPM_NO_MATCHING_VERSION',
        'ERR_PNPM_PACKAGE_NOT_FOUND',
        'ERR_PNPM_FETCH_404',
      ].includes(code ?? error.code);
    unavailable(
      `Registry query failed (${code ?? 'transport error'})`,
      retryable,
    );
  }
}

async function download(url) {
  assert.equal(
    new URL(url).origin,
    new URL(registry).origin,
    'Unexpected tarball registry',
  );
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  }).catch(() => unavailable('Registry download unavailable', true));
  if (!response.ok) {
    await response.body?.cancel();
    const { status } = response;
    unavailable(
      `Tarball request failed (${status})`,
      [404, 429].includes(status) || status >= 500,
    );
  }
  return Buffer.from(await response.arrayBuffer());
}
