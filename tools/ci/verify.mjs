import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { verifyRegistryPackage, workflow, checkTag } from '../utils/ci.mjs';
import { livePackage } from '../utils/release.mjs';

export async function run({ registryOnly }) {
  if (registryOnly)
    assert.ok(
      !process.env.GITHUB_ACTIONS,
      'CI requires remote tag verification',
    );
  const pkg = livePackage();
  const {
    PNPM_CONFIG_REGISTRY: registry,
    RELEASE_INTEGRITY: integrity,
    RELEASE_VERSION,
    GITHUB_STEP_SUMMARY,
  } = process.env;
  assert.equal(pkg.version, RELEASE_VERSION);
  assert.equal(registry, 'https://registry.npmjs.org/');
  assert.match(integrity, /^sha512-[A-Za-z0-9+/]{86}==$/u);
  for (let attempt = 1; ; attempt++) {
    try {
      await verifyRegistryPackage(pkg, integrity);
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
  if (GITHUB_STEP_SUMMARY)
    appendFileSync(GITHUB_STEP_SUMMARY, `\n${message}\n`);
  if (registryOnly) return;
  const { env, candidate, git, summary } = workflow();
  candidate.evidence = JSON.parse(env.RELEASE_EVIDENCE);
  assert.ok(
    checkTag(candidate, git).exists,
    'Missing remote tag after verification',
  );
  summary(`Verified conventions-v${candidate.version} at ${candidate.commit}.`);
}
