import { test } from 'node:test';
import { workflow, evidence, tagged, mismatchedTag } from './workflow.mjs';

test('confirmation requires the remote tag to match the release evidence', (t) => {
  const { invoke } = workflow(t);
  const env = { RELEASE_EVIDENCE: JSON.stringify(evidence) };
  invoke('confirm', { env, data: tagged });
  invoke('confirm', { env }, true);
  invoke('confirm', { env, data: mismatchedTag }, true);
});
