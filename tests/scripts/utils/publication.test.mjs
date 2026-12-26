import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  publicationEvidence,
  requirePublicationResult,
  requirePublication,
  verifyBase,
} from '../../../scripts/utils/publication.mjs';
import { publicationJobs, recovery } from '../publication.mjs';
import {
  base,
  api,
  archive,
  oid,
  prior,
  head,
  version,
} from '../ci/workflow.mjs';
import { integrityOf } from '../../../scripts/utils/release.mjs';

test('the base must match npm latest, the annotated commit and its integrity', () => {
  const { tag, published } = recovery();
  const { integrity } = published.dist;
  const check = (latest, hash, annotation) =>
    verifyBase(base, prior, oid, latest, hash, (path) => {
      assert.equal(path, 'git/tags/' + oid);
      return annotation;
    });
  assert.deepEqual(check(prior, integrity, tag), {
    commit: base,
    tag: tag.tag,
    integrity,
  });
  assert.throws(() => check(version, integrity, tag), /latest differ/);
  assert.throws(
    () => check(prior, integrityOf('other'), tag),
    /integrity differ/,
  );
  assert.throws(
    () =>
      check(prior, integrity, {
        ...tag,
        object: { type: 'commit', sha: head },
      }),
    /annotated release tag/,
  );
});

test('publication evidence requires both jobs at the commit and five unique, completed steps in order', () => {
  const { plan, job, steps } = publicationJobs(base);
  const other = '0'.repeat(40);
  const extra = { name: 'Setup', status: 'completed', conclusion: 'success' };
  requirePublicationResult(
    [{ ...job, steps: [extra, ...steps] }, plan],
    'success',
    base,
  );
  for (const jobs of [
    [],
    [job],
    [plan],
    [plan, plan, job],
    [plan, job, job],
    [{ ...plan, name: 'other' }, job],
    [plan, { ...job, name: 'other' }],
    [{ ...plan, head_sha: other }, job],
    [plan, { ...job, head_sha: other }],
    [{ ...plan, status: 'in_progress' }, job],
    [plan, { ...job, status: 'in_progress' }],
    [{ ...plan, conclusion: 'failure' }, job],
    [plan, { ...job, steps: undefined }],
  ])
    assert.equal(publicationEvidence(jobs, base), undefined);
  for (const altered of [
    [],
    steps.toReversed(),
    ...steps.flatMap((step, i) => [
      steps.toSpliced(i, 1),
      [...steps, step],
      steps.with(i, { ...step, name: 'renamed' }),
      steps.with(i, { ...step, status: 'in_progress' }),
      steps.with(i, { ...step, conclusion: null }),
    ]),
  ]) {
    const jobs = [plan, { ...job, steps: altered }];
    assert.equal(publicationEvidence(jobs, base), undefined);
    assert.throws(
      () => requirePublicationResult(jobs, 'success', base),
      /publication evidence/,
    );
  }
});

test('only a failure confined to final verification permits read-only recovery', () => {
  for (const conclusion of ['success', 'failure']) {
    const { plan, job, steps } = publicationJobs(base, conclusion);
    const check = (publish) =>
      requirePublicationResult([plan, publish], conclusion, base);
    check(job);
    assert.throws(
      () => check({ ...job, conclusion: 'skipped' }),
      /publication result/,
    );
    for (const altered of [
      [
        ...steps,
        { name: 'Another failure', status: 'completed', conclusion: 'failure' },
      ],
      ...steps.map((step, i) =>
        steps.with(i, {
          ...step,
          conclusion: step.conclusion === 'success' ? 'failure' : 'success',
        }),
      ),
    ])
      assert.throws(
        () => check({ ...job, steps: altered }),
        /publication result/,
      );
  }
});

test('recovery compares the original package, annotated tag and npm bytes even after artifact expiration', async () => {
  const {
    data,
    tag,
    record,
    published,
    artifact,
    responses,
    jobs,
    attempt,
    validationRun,
  } = recovery();
  const tagPath = api + 'git/tags/' + oid;
  const wrongDigest = 'sha256:' + '0'.repeat(64);
  const calls = [];
  function check(patch = {}) {
    const input = {
      ['git ls-tree -r --name-only -z ' + base + ' -- package.json packages']:
        'package.json\0packages/cli/package.json\0',
      ['git show ' + base + ':package.json']: { private: true },
      ...data,
      ...patch,
    };
    function read(key) {
      if (!Object.hasOwn(input, key)) throw new Error('Unexpected call ' + key);
      return input[key];
    }
    calls.length = 0;
    return requirePublication(
      base,
      (path) => read(api + path),
      (args) => {
        const value = read('git ' + args.join(' '));
        return typeof value === 'string' ? value : JSON.stringify(value);
      },
      async (url) => {
        calls.push(url);
        if (url === published.dist.tarball)
          return new Response(input.archive ?? archive);
        assert.equal(
          url,
          'https://registry.npmjs.org/@devel-solid%2fconventions',
        );
        return Response.json(input.registry);
      },
    );
  }
  const removed = responses({ artifacts: [] });
  for (const patch of [
    {},
    removed,
    responses({ artifacts: [{ ...artifact, expired: true }] }),
  ]) {
    assert.deepEqual(await check(patch), {
      run: 7,
      attempt: 1,
      artifactId: record.artifactId,
      integrity: published.dist.integrity,
    });
    assert.equal(calls.at(-1), published.dist.tarball);
  }
  for (const patch of [
    {
      ...removed,
      [attempt]: { ...validationRun, run_attempt: record.attempt + 1 },
    },
    { [jobs]: { ...data[jobs], total_count: 3 } },
    { [jobs]: { jobs: [data[jobs].jobs[1]], total_count: 1 } },
    {
      [api + 'git/ref/tags/' + tag.tag]: {
        object: { type: 'commit', sha: oid },
      },
    },
    { [api + 'commits/' + base + '/pulls']: [] },
  ]) {
    await assert.rejects(check(patch), assert.AssertionError);
    assert.deepEqual(calls, []);
  }
  const alteredTag = {
    [tagPath]: {
      ...tag,
      message: tag.message.replace(record.digest, wrongDigest),
    },
  };
  for (const artifacts of [
    removed,
    responses({ artifacts: [{ ...artifact, digest: wrongDigest }] }),
  ]) {
    await assert.rejects(
      check({ ...artifacts, ...alteredTag }),
      /differs from GitHub artifact/,
    );
  }
  for (const patch of [{}, removed]) {
    await assert.rejects(
      check({ ...patch, archive: 'changed' }),
      /Downloaded archive integrity/,
    );
    await assert.rejects(
      check({
        ...patch,
        [tagPath]: {
          ...tag,
          message: tag.message.replace(
            published.dist.integrity,
            integrityOf('other'),
          ),
        },
      }),
      /integrity|artifact/i,
    );
  }
  await assert.rejects(
    check({
      registry: {
        ...data.registry,
        versions: {
          [prior]: { ...published, bin: { conventions: 'src/cli.mjs' } },
        },
      },
    }),
    /Registry executable/,
  );
});
