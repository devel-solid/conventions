import assert from 'node:assert/strict';
import { readFileSync, appendFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { integrityOf, registryState } from '../../helpers/ci.mjs';
import { PACKAGE_NAME } from '../../../src/cli/helpers/product.mjs';
import { components, registryRead } from '../../helpers/release.mjs';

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
assert.equal(registry, 'https://registry.npmjs.org/');
assert.match(integrity, /^sha512-[A-Za-z0-9+/]{86}==$/u);
for (let attempt = 1; ; attempt++) {
  try {
    const { versions } = await registryState();
    if (!Object.hasOwn(versions, RELEASE_VERSION))
      throw Object.assign(new Error('Version not visible in npm'), {
        retryable: true,
      });
    const published = versions[RELEASE_VERSION];
    for (const field of ['name', 'version', 'license'])
      assert.equal(published[field], pkg[field], `Registry differs: ${field}`);
    assert.deepEqual(published.bin, pkg.bin, 'Registry executable differs');
    assert.equal(
      published.dist?.integrity,
      integrity,
      'Registry integrity differs',
    );
    const response = await registryRead(published.dist.tarball);
    assert.equal(
      integrityOf(Buffer.from(await response.arrayBuffer())),
      integrity,
      'Downloaded archive integrity differs',
    );
    break;
  } catch (error) {
    const transient =
      error.retryable ||
      error.name === 'TimeoutError' ||
      [
        'ETIMEDOUT',
        'ECONNRESET',
        'EAI_AGAIN',
        'UND_ERR_CONNECT_TIMEOUT',
        'UND_ERR_SOCKET',
      ].includes(error.cause?.code);
    if (!transient) throw error;
    if (attempt >= 6)
      throw new Error(
        `Verify ${pkg.name}@${pkg.version} again without republishing. ${error.message}`,
      );
    await setTimeout(10000);
  }
}
const message = `Registry identity and downloaded archive integrity verified for ${pkg.name}@${pkg.version}.`;
console.log(message);
if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `\n${message}\n`);
