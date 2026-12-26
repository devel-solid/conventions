import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { page } from '../archive.mjs';
import { integrityOf } from '../../../scripts/utils/ci.mjs';
import {
  workflow,
  version,
  archive,
  digest,
  head,
  listing,
  tag,
  commit,
  api,
  base,
  name,
} from './workflow.mjs';

test('preparation verifies both hashes and binds the original archive to one tag', (t) => {
  const {
    invoke,
    write,
    root,
    selected,
    tagged,
    integrity,
    evidence,
    message,
    mismatchedTag,
  } = workflow(t);
  const file = 'pr-release/devel-solid-conventions-' + version + '.tgz';
  write(file, archive);
  for (const change of [
    { integrity: integrityOf('other') },
    { digest: 'sha256:' + digest('other') },
    { base: head },
    { tree: head },
    { artifactId: null },
    { unexpected: 'field' },
  ])
    invoke(
      'ci:prepare',
      { env: { PR_ARTIFACT: JSON.stringify({ ...selected, ...change }) } },
      true,
    );
  const { calls, output, exports } = invoke('ci:prepare', {
    data: { ...tagged, list: '', tag: listing },
  });
  assert.equal(output, 'upload=true');
  assert.equal(
    exports,
    `RELEASE_VERSION=${version}\nRELEASE_ARCHIVE=${join(root, file)}\nRELEASE_INTEGRITY=${integrity}\nRELEASE_EVIDENCE=${JSON.stringify(evidence)}`,
  );
  const writes = calls.filter(([, op]) => ['-c', 'push'].includes(op));
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[0].slice(5), [
    'tag',
    '-a',
    tag,
    commit,
    '-m',
    message,
  ]);
  assert.deepEqual(writes[1], ['git', 'push', 'origin', 'refs/tags/' + tag]);
  const mismatch = invoke('ci:prepare', { data: mismatchedTag }, true);
  assert.match(mismatch.stderr, /differs from the validated PR artifact/);
  assert.ok(mismatch.calls.every(([, op]) => !['-c', 'push'].includes(op)));
  assert.match(
    invoke('ci:prepare', { data: { tag: ' ' } }, true).stderr,
    /unconfirmed/,
  );
  assert.match(
    invoke(
      'ci:prepare',
      { data: { list: listing.replace(version, '1.1.0') } },
      true,
    ).stderr,
    /regression/,
  );
});

test('recovery needs proof that every earlier attempt skipped or rejected upload', (t) => {
  const { invoke, write, tagged, registry } = workflow(t);
  write('pr-release/devel-solid-conventions-' + version + '.tgz', archive);
  function history(conclusion, rejected = false, prepare = 'success') {
    const steps = [
      {
        name: 'Verify downloaded bytes, reconcile npm and bind the tag',
        conclusion: prepare,
      },
      { name: 'Upload if authorized', conclusion },
      {
        name: 'Confirm rejected upload',
        conclusion: rejected ? 'success' : 'skipped',
      },
    ];
    return page('jobs', [{ name: 'Publish to npm', head_sha: commit, steps }]);
  }
  function resume(attempts = [], data = {}, failure = false) {
    const responses = { ...tagged, ...data };
    attempts.forEach(
      (item, i) =>
        (responses[api + `actions/runs/12/attempts/${i + 1}/jobs`] = item),
    );
    const env = { GITHUB_RUN_ATTEMPT: String(attempts.length + 1) };
    const result = invoke('ci:prepare', { env, data: responses }, failure);
    assert.ok(result.calls.every(([, op]) => !['-c', 'push'].includes(op)));
    return result.output;
  }
  const skipped = history('skipped'),
    accepted = history('success');
  for (const attempt of [
    skipped,
    history('skipped', false, 'cancelled'),
    history('failure', true),
  ])
    assert.equal(resume([attempt]), 'upload=true');
  const duplicate = history('skipped');
  duplicate.jobs[0].steps.push(...accepted.jobs[0].steps);
  const missing = history('skipped');
  missing.jobs[0].steps.splice(1, 1);
  const wrong = history('skipped');
  wrong.jobs[0].head_sha = base;
  const noRejection = history('skipped');
  noRejection.jobs[0].steps.pop();
  for (const attempt of [
    noRejection,
    history('skipped', true),
    duplicate,
    missing,
    wrong,
    { jobs: [] },
    { ...skipped, total_count: 2 },
    { total_count: 2, jobs: [...accepted.jobs, ...skipped.jobs] },
  ])
    assert.equal(resume([attempt]), 'upload=false');
  for (const conclusion of ['success', 'failure', 'cancelled', null]) {
    const attempt = history(conclusion);
    assert.equal(resume([attempt]), 'upload=false');
    assert.equal(resume([attempt, skipped]), 'upload=false');
    resume([attempt], { list: '' }, true);
  }
  assert.equal(resume(), 'upload=false');
  const advanced = { ...registry, 'dist-tags': { latest: '1.1.0' } };
  const occupied = { ...advanced, versions: { [version]: {} } };
  assert.equal(resume([], { registry: occupied }), 'upload=false');
  resume([], { registry: occupied, list: '' }, true);
  resume([], { registry: advanced, list: '' }, true);
  resume([skipped], { registry: advanced }, true);
  resume([skipped], { registry: { name } }, true);
});
