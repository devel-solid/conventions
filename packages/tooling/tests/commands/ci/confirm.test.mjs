import { test } from 'node:test';
import { workflow } from './workflow.mjs';

test('confirmation requires the remote tag to match the release evidence', (t) => {
  const { invoke, evidence, tagged, mismatchedTag } = workflow(t);
  const env = { RELEASE_EVIDENCE: JSON.stringify(evidence) };
  invoke('confirm', { env, data: tagged });
  invoke('confirm', { env }, true);
  invoke('confirm', { env, data: mismatchedTag }, true);
});
