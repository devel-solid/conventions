import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validation } from '../archive.mjs';
import {
  workflow,
  version,
  tree,
  base,
  api,
  commit,
  head,
  prior,
} from './workflow.mjs';

test('a protected main push selects only the successful validation of that merge', (t) => {
  const { invoke, integrity, pr, selected, push } = workflow(t);
  const candidate = { version, tree, base, attempt: 2, integrity };
  const { responses } = validation(pr, candidate, selected.digest);
  const data = {
    ...responses(),
    [api + 'commits/' + commit + '/pulls']: [pr],
  };
  assert.equal(
    invoke('ci:plan', { data }).output,
    'artifact=' + JSON.stringify(selected),
  );
  function plan(options) {
    const result = invoke('ci:plan', { data, ...options }, true);
    assert.equal(result.output, '');
    return result;
  }
  const missing = plan({ data: { ...data, ...responses({ artifacts: [] }) } });
  assert.match(missing.stderr, /Expected one matching PR artifact/);
  for (const key of ['SHA', 'REF', 'REF_PROTECTED', 'REPOSITORY', 'EVENT_NAME'])
    plan({ env: { ['GITHUB_' + key]: 'other' } });
  plan({ env: { GITHUB_REF: 'refs/tags/conventions-v' + version } });
  for (const change of [
    { forced: true },
    { ref: 'refs/heads/dev' },
    { before: undefined },
    { after: base },
    { before: '0'.repeat(40) },
    { before: head },
  ])
    plan({ event: { ...push, ...change } });
  for (const release of [prior, '0.1.0', '1.2']) plan({ release });
});
