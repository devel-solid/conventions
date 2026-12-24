import assert from 'node:assert/strict';
import { workflow, checkTag } from '../../utils/ci.mjs';

export function run() {
  const { env, candidate, git, summary } = workflow();
  candidate.evidence = JSON.parse(env.RELEASE_EVIDENCE);
  assert.ok(
    checkTag(candidate, git).exists,
    'Missing remote tag after verification',
  );
  summary(`Verified conventions-v${candidate.version} at ${candidate.commit}.`);
}
