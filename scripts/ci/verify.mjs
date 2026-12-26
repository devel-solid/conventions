import { readArgs, usage } from '../utils/arguments.mjs';
import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { verifyRegistryPackage, workflow, checkTag } from '../utils/ci.mjs';
import { validateReleaseEvidence } from '../utils/tags.mjs';
import { livePackage } from '../utils/release.mjs';

const { values } = readArgs(0, { 'registry-only': { type: 'boolean' } });
const registryOnly = values['registry-only'];
const { CI, GITHUB_ACTIONS, RELEASE_EVIDENCE } = process.env;
if (registryOnly && (GITHUB_ACTIONS || (CI && !/^(?:false|0)$/iu.test(CI))))
  usage('CI requires remote tag verification');
const pkg = livePackage();
const {
  PNPM_CONFIG_REGISTRY: registry,
  RELEASE_INTEGRITY: integrity,
  RELEASE_VERSION,
} = process.env;
assert.equal(pkg.version, RELEASE_VERSION);
assert.equal(registry, 'https://registry.npmjs.org/');
assert.match(integrity, /^sha512-[A-Za-z0-9+/]{86}==$/u);
let evidence;
if (!registryOnly) {
  assert.ok(RELEASE_EVIDENCE, 'Missing release evidence');
  evidence = validateReleaseEvidence(JSON.parse(RELEASE_EVIDENCE));
}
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
if (registryOnly) console.log(message);
else {
  const { candidate, git, summary } = workflow();
  summary(message);
  candidate.evidence = evidence;
  assert.ok(
    checkTag(candidate, git).exists,
    'Missing remote tag after verification',
  );
  summary(`Verified conventions-v${candidate.version} at ${candidate.commit}.`);
}
