import assert from 'node:assert/strict';
import test from 'node:test';
import {
  publisher,
  base,
  head,
  merge,
  name,
  integrity,
  createRelease,
} from './release-fixtures.mjs';
import {
  tree,
  message,
  registry,
  attempt,
  tag,
  view,
  queue,
  createDelivery,
} from './delivery.mjs';

test('bind the exact merged PR, publication attempt, inspection, tag and registry evidence', (t) => {
  const release = createRelease();
  const {
    pr,
    steps,
    plan,
    job,
    run,
    validation,
    evidence,
    annotation,
    metadata,
    delivery,
  } = createDelivery();
  const { invoke } = publisher(t);
  const verify = (patch = {}, error, args = release) =>
    invoke('release:verify', args, { ...delivery, ...patch }, error);
  const { result, calls } = verify();
  assert.equal(result.npm, 'success');
  assert.equal(result.merge, merge);
  assert.deepEqual(result.validation, {
    run: 11,
    attempt: 2,
    url: validation.html_url,
    tree,
  });
  assert.equal(result.artifactId, 20);
  assert.equal(result.digest, evidence.digest);
  assert.equal(result.tag, annotation.tag);
  assert.equal(result.integrity, integrity);
  assert.ok(!calls.some((c) => c.includes('--log')));
  assert.equal(calls.filter((c) => c === registry).length, 1);
  verify({}, /full base and head SHAs/, release.with(2, 'HEAD'));
  verify({}, /Expected release/, [...release.slice(0, -1), '1.1.1']);
  verify({ 'git show': { name, version: '1.0.0' } }, /advance main/);
  for (const patch of [{ state: 'CLOSED' }, { headRefOid: base }])
    verify({ 'gh pr view': { ...pr, ...patch } }, /merged PR/);
  for (const jobs of [
    [plan],
    [{ ...plan, conclusion: 'failure' }, job],
    [plan, { ...job, conclusion: 'failure' }],
    [plan, { ...job, steps: steps.slice(0, -1) }],
  ])
    verify({ [view]: { ...run, jobs } }, /success/);
  for (const altered of [
    steps.toSpliced(2, 1),
    [...steps, steps[2]],
    steps.toSpliced(3, 1),
    steps.with(3, { ...steps[3], conclusion: 'success' }),
  ]) {
    const jobs = [plan, { ...job, steps: altered }];
    const failed = verify({ [view]: { ...run, jobs } }, /upload/i);
    assert.ok(!failed.calls.includes(registry));
  }
  for (const invalid of [
    'Integrity: ' + integrity,
    annotation.message + '\n' + annotation.message,
    'Release: {',
    ...[
      { pr: 3 },
      { head: base },
      { base: merge },
      { tree: head },
      { artifactId: 0 },
      { attempt: 0 },
      { runId: null },
      { digest: 'other' },
    ].map((patch) => message({ ...evidence, ...patch })),
  ])
    verify(
      { [tag]: { ...annotation, message: invalid } },
      /Release|release|artifact|another PR|tree differs|Invalid syntax/,
    );
  for (const patch of [
    { name: 'other' },
    { version: '0.0.0' },
    { dist: { integrity: integrity.replaceAll('A', 'B') } },
  ])
    verify({ [registry]: { ...metadata, ...patch } }, /equal|integrity/);
  for (const patch of [
    { run_attempt: 1 },
    { head_sha: base },
    { conclusion: 'failure' },
    { path: 'other' },
    { display_title: 'Validate PR 3' },
  ])
    verify({ [attempt]: { ...validation, ...patch } }, /validation attempt/);
  for (const patch of [
    { sha: base },
    { object: { ...annotation.object, sha: base } },
    { message: annotation.message.replace(integrity, 'mismatch') },
  ])
    verify({ [tag]: { ...annotation, ...patch } }, /annotated|integrity/);
});

test('resume a disconnected watch on the same attempt and query npm only after success', (t) => {
  const release = createRelease();
  const { run, delivery } = createDelivery();
  const { invoke } = publisher(t);
  const active = { ...run, status: 'in_progress' };
  const follow = (patch, error) =>
    invoke(
      'release:verify',
      release,
      { ...delivery, 'gh run list': [active], 'gh run watch': null, ...patch },
      error,
    );
  const { calls } = follow({
    'gh run list': queue([], [{ ...active, headSha: head }], [active]),
    [view]: queue(active, run),
  });
  assert.equal(calls.filter((c) => c.startsWith('gh run watch')).length, 2);
  for (const patch of [
    { attempt: 2 },
    { headSha: head },
    { databaseId: 77 },
    { conclusion: 'failure' },
    { conclusion: 'cancelled' },
  ])
    follow({ [view]: { ...run, ...patch } }, /changed|ended/);
  assert.ok(!follow({ [view]: active }, /pending/).calls.includes(registry));
  for (const list of [[run, run], [{ ...run, attempt: undefined }], null])
    assert.equal(
      follow({ 'gh run list': list }, /Ambiguous|Invalid|failed/).calls.filter(
        (c) => c.startsWith('gh run list'),
      ).length,
      1,
    );
});
