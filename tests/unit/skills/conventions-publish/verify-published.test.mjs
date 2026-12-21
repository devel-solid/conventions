import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  canVerifyPublication,
  uploadOutcome,
  uploadRuledOut,
  shouldUpload,
  queryRegistry,
  registryQueryFailure,
  verifyPublished,
} from '../../../../.agents/skills/conventions-publish/scripts/verify-published.mjs';

const pkg = {
  name: '@devel-solid/conventions',
  version: '0.9.1',
  license: 'MIT',
  bin: { conventions: 'dist/cli.js' },
};
const archive = Buffer.from('reviewed archive fixture');
const integrity =
  'sha512-' + createHash('sha512').update(archive).digest('base64');
const published = {
  ...pkg,
  dist: { integrity, tarball: 'https://registry.npmjs.org/fixture.tgz' },
};
const unavailable = () =>
  Object.assign(new Error('not available yet'), { retryable: true });

test('registry lookup runs pnpm directly with bounded network and process timeouts', () => {
  const registry = 'https://registry.npmjs.org/';
  const result = queryRegistry(pkg, registry, (command, args, options) => {
    assert.equal(command, 'pnpm');
    assert.deepEqual(args, [
      'view',
      `${pkg.name}@${pkg.version}`,
      '--json',
      '--registry',
      registry,
    ]);
    assert.equal(options.timeout, 20000);
    assert.equal(options.env.PNPM_CONFIG_FETCH_RETRIES, '0');
    assert.equal(options.env.PNPM_CONFIG_FETCH_TIMEOUT, '15000');
    return JSON.stringify(published);
  });
  assert.deepEqual(result, published);
});

test('the observed pnpm package-not-found response retries verification while authentication fails immediately', async () => {
  const response = (code) =>
    registryQueryFailure({ stdout: JSON.stringify({ error: { code } }) });
  let calls = 0;
  let waits = 0;
  await verifyPublished(pkg, integrity, {
    view: async () => {
      if (++calls === 1) throw response('ERR_PNPM_PACKAGE_NOT_FOUND');
      return published;
    },
    download: async () => archive,
    wait: async () => {
      waits++;
    },
  });
  assert.equal(calls, 2);
  assert.equal(waits, 1);
  for (const error of [
    response('E403'),
    response('ERR_PNPM_FETCH_401'),
    registryQueryFailure({ code: 'ENOENT' }),
  ]) {
    await assert.rejects(
      verifyPublished(pkg, integrity, {
        view: async () => {
          throw error;
        },
        download: async () => assert.fail('No valid metadata'),
        wait: async () => assert.fail('Permanent errors must not retry'),
      }),
      /Registry query failed/,
    );
  }
});

test('only success or the specific accepted-upload timeout can proceed to registry verification', () => {
  assert.equal(canVerifyPublication(0, ''), true);
  assert.equal(
    canVerifyPublication(1, 'Error: ERR_PNPM_PUBLISH_AVAILABILITY_TIMEOUT'),
    true,
  );
  for (const [status, output] of [
    [1, 'ERR_PNPM_PUBLISH_AVAILABILITY_CHECK_FAILED'],
    [1, 'E403: authentication failed'],
    [1, 'ERR_PNPM_PUBLISH_AVAILABILITY_TIMEOUT_OTHER'],
    [1, ''],
    [null, 'ERR_PNPM_PUBLISH_AVAILABILITY_TIMEOUT'],
  ])
    assert.equal(canVerifyPublication(status, output), false);
});

test('an accepted publication is confirmed by registry metadata and actual archive bytes', async () => {
  const requested = [];
  const result = await verifyPublished(pkg, integrity, {
    view: async () => published,
    download: async (url) => {
      requested.push(url);
      return archive;
    },
    wait: async () => assert.fail('Already available'),
  });
  assert.equal(result, published);
  assert.deepEqual(requested, [published.dist.tarball]);
});

test('transient metadata and tarball unavailability retry only reads within the limit', async () => {
  let views = 0,
    downloads = 0,
    waits = 0;
  await verifyPublished(
    pkg,
    integrity,
    {
      view: async () => {
        if (++views === 1) throw unavailable();
        return published;
      },
      download: async () => {
        if (++downloads === 1) throw unavailable();
        return archive;
      },
      wait: async () => {
        waits++;
      },
    },
    3,
  );
  assert.equal(views, 3);
  assert.equal(downloads, 2);
  assert.equal(waits, 2);
  views = waits = 0;
  await assert.rejects(
    verifyPublished(
      pkg,
      integrity,
      {
        view: async () => {
          views++;
          throw unavailable();
        },
        download: async () => assert.fail('Metadata unavailable'),
        wait: async () => {
          waits++;
        },
      },
      2,
    ),
    /not available yet/,
  );
  assert.equal(views, 2);
  assert.equal(waits, 1);
});

test('identity, integrity, authentication and corrupt archive failures cannot become successful delivery', async () => {
  for (const metadata of [
    { ...published, name: '@example/other' },
    { ...published, version: '0.9.0' },
    { ...published, license: 'other' },
    { ...published, bin: { conventions: 'other.js' } },
    { ...published, dist: { ...published.dist, integrity: 'sha512-other' } },
  ])
    await assert.rejects(
      verifyPublished(pkg, integrity, {
        view: async () => metadata,
        download: async () => assert.fail('Metadata mismatch'),
        wait: async () => assert.fail('Mismatch must not retry'),
      }),
    );
  for (const io of [
    {
      view: async () => {
        throw new Error('unauthorized');
      },
      download: async () => archive,
    },
    {
      view: async () => published,
      download: async () => Buffer.from('corrupt'),
    },
  ])
    await assert.rejects(
      verifyPublished(pkg, integrity, {
        ...io,
        wait: async () => assert.fail('Permanent failures must not retry'),
      }),
    );
});

test('recovery only allows upload after a pre-upload interruption or an explicit rejection', () => {
  const metadata = {
    name: pkg.name,
    versions: { '0.9.0': {} },
    'dist-tags': { latest: '0.9.0' },
  };
  const sha = 'a'.repeat(40);
  function history(conclusion, prepare = 'success', rejected = false) {
    return {
      total_count: 1,
      jobs: [
        {
          name: 'Publish to npm',
          head_sha: sha,
          steps: [
            {
              name: 'Verify downloaded bytes, reconcile npm and bind the tag',
              conclusion: prepare,
            },
            { name: 'Upload if authorized', conclusion },
            {
              name: 'Confirm rejected upload',
              conclusion: rejected ? 'success' : 'skipped',
            },
          ],
        },
      ],
    };
  }
  const resume = (...attempts) =>
    shouldUpload(pkg.version, metadata, true, attempts.length + 1, (i) =>
      uploadRuledOut(attempts[i - 1], sha),
    );
  const interrupted = history('skipped', 'cancelled');
  assert.equal(resume(interrupted), true);
  assert.equal(resume(history('skipped', 'success')), true);
  assert.equal(resume(history('failure', 'success', true)), true);
  assert.equal(resume(), false);
  assert.equal(uploadRuledOut(interrupted, 'b'.repeat(40)), false);
  assert.equal(resume({ jobs: [] }), false);
  const accepted = history('success');
  assert.equal(resume({ ...interrupted, total_count: 2 }), false);
  assert.equal(
    resume({ total_count: 2, jobs: [...interrupted.jobs, ...accepted.jobs] }),
    false,
  );
  const ambiguous = history('skipped');
  ambiguous.jobs[0].steps.push(...accepted.jobs[0].steps);
  assert.equal(resume(ambiguous), false);
  for (const result of ['success', 'failure', 'cancelled', null]) {
    assert.equal(resume(history(result)), false);
    assert.equal(resume(history(result), interrupted), false);
    assert.equal(
      shouldUpload(pkg.version, metadata, false, 2, () =>
        uploadRuledOut(history(result), sha),
      ),
      false,
    );
  }
  assert.equal(
    shouldUpload(
      pkg.version,
      { ...metadata, versions: { [pkg.version]: published } },
      true,
      2,
      () => assert.fail(),
    ),
    false,
  );
  assert.throws(() => shouldUpload(pkg.version, {}, true, 2, () => true));
});

test('an accepted timeout and unknown upload outcome use read-only recovery', () => {
  assert.equal(uploadOutcome(0, ''), 'accepted');
  assert.equal(
    uploadOutcome(1, 'ERR_PNPM_PUBLISH_AVAILABILITY_TIMEOUT'),
    'timeout',
  );
  assert.equal(uploadOutcome(1, 'PUT registry - 403 Forbidden'), 'rejected');
  assert.equal(uploadOutcome(1, 'GET registry - 403 Forbidden'), 'unknown');
  assert.equal(uploadOutcome(null, 'connection reset'), 'unknown');
  for (const code of ['ERR_PNPM_FETCH_503', 'ERR_PNPM_FETCH_429', 'ETIMEDOUT'])
    assert.equal(
      registryQueryFailure({ stdout: JSON.stringify({ error: { code } }) })
        .retryable,
      true,
    );
});
