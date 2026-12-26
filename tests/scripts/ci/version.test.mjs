import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page, validation } from '../archive.mjs';
import { integrityOf } from '../../../scripts/utils/ci.mjs';
import { workflow, base, oid, prior, version, api, head } from './workflow.mjs';

test('a PR needs a verified base and an unoccupied numeric increase', (t) => {
  const { invoke, integrity, pr, registry } = workflow(t);
  const success = { status: 'completed', conclusion: 'success' };
  const run = {
    ...success,
    id: 7,
    path: '.github/workflows/publish.yml',
    event: 'push',
    head_branch: 'main',
    head_sha: base,
    run_attempt: 1,
  };
  const job = { ...success, name: 'Publish to npm', head_sha: base };
  const tag = {
    sha: oid,
    tag: 'conventions-v' + prior,
    object: { type: 'commit', sha: base },
    message: 'Integrity: ' + integrity,
  };
  function check(changes, failure = true) {
    const {
      pull_request = pr,
      release = version,
      publish = job,
      annotation = tag,
      tagged = '',
      metadata = registry,
    } = changes;
    const data = {
      [`${api}actions/workflows/publish.yml/runs?branch=main&event=push&head_sha=${base}`]:
        page('workflow_runs', [run]),
      [api + 'actions/runs/7/attempts/1/jobs']: page('jobs', [publish]),
      ['git rev-parse refs/tags/conventions-v' + prior]: oid,
      [api + 'git/tags/' + oid]: annotation,
      ['git tag --list conventions-v' + release]: tagged,
      registry: metadata,
    };
    const env = { GITHUB_EVENT_NAME: 'pull_request' };
    return invoke(
      'ci:version',
      { env, event: { pull_request }, release, data },
      failure,
    );
  }
  assert.equal(check({}, false).exports, 'RELEASE_VERSION=' + version);
  for (const release of [prior, '1.0.0', '1.2.3-beta']) check({ release });
  for (const overrides of [
    { pull_request: { ...pr, head: { repo: { full_name: 'other' } } } },
    { publish: { ...job, conclusion: 'skipped' } },
    { annotation: { ...tag, object: { type: 'commit', sha: head } } },
    { metadata: { ...registry, 'dist-tags': { latest: '1.0.0' } } },
    {
      metadata: {
        ...registry,
        versions: { [prior]: { dist: { integrity: integrityOf('other') } } },
      },
    },
    {
      metadata: {
        ...registry,
        versions: { ...registry.versions, [version]: {} },
      },
    },
    { tagged: 'existing' },
  ])
    check(overrides);
});

test('recheck only a failed final verification against the original merge, artifact and npm bytes', (t) => {
  const { invoke, integrity, pr, registry, pkg, evidence } = workflow(t);
  const parent = 'f'.repeat(40);
  const tree = evidence.tree;
  const merged = {
    ...pr,
    merge_commit_sha: base,
    base: { ...pr.base, sha: parent },
  };
  const record = { ...evidence, base: parent };
  const { responses, artifact } = validation(
    merged,
    { ...record, version: prior, integrity },
    record.digest,
  );
  const run = {
    id: 7,
    path: '.github/workflows/publish.yml',
    head_sha: base,
    head_branch: 'main',
    event: 'push',
    run_attempt: 1,
    status: 'completed',
    conclusion: 'failure',
  };
  const plan = {
    name: 'plan',
    head_sha: base,
    status: 'completed',
    conclusion: 'success',
  };
  const steps = [
    ['Download the approved PR tarball', 'success'],
    ['Verify downloaded bytes, reconcile npm and bind the tag', 'success'],
    ['Upload if authorized', 'success'],
    ['Confirm rejected upload', 'skipped'],
    ['Verify registry metadata, downloaded bytes and remote tag', 'failure'],
  ].map(([name, conclusion]) => ({ name, conclusion, status: 'completed' }));
  const job = { ...plan, name: 'Publish to npm', conclusion: 'failure', steps };
  const tag = {
    sha: oid,
    tag: 'conventions-v' + prior,
    object: { type: 'commit', sha: base },
    message: 'Integrity: ' + integrity + '\nRelease: ' + JSON.stringify(record),
  };
  const original = { ...pkg, version: prior };
  const published = {
    ...original,
    bin: pkg.publishConfig.bin,
    dist: { integrity, tarball: 'https://registry.npmjs.org/fixture.tgz' },
  };
  const jobs = api + 'actions/runs/7/attempts/1/jobs';
  const data = {
    ...responses(),
    [api +
    'actions/workflows/publish.yml/runs?branch=main&event=push&head_sha=' +
    base]: page('workflow_runs', [run]),
    [jobs]: page('jobs', [plan, job]),
    ['git show ' + base + ':packages/cli/package.json']: original,
    ['git rev-parse ' + base + '^1']: parent,
    ['git rev-parse ' + base + '^{tree}']: tree,
    ['git merge-base --is-ancestor ' + parent + ' ' + base]: '',
    [api + 'commits/' + base + '/pulls']: [merged],
    [api + 'git/ref/tags/' + tag.tag]: { object: { type: 'tag', sha: oid } },
    [api + 'git/tags/' + oid]: tag,
    ['git rev-parse refs/tags/' + tag.tag]: oid,
    ['git tag --list conventions-v' + version]: '',
    registry: { ...registry, versions: { [prior]: published } },
  };
  function check(patch = {}, failure = true) {
    const result = invoke(
      'ci:version',
      {
        env: { GITHUB_EVENT_NAME: 'pull_request' },
        event: { pull_request: pr },
        data: { ...data, ...patch },
        manifest: {
          ...pkg,
          publishConfig: { bin: { conventions: 'next.js' } },
        },
      },
      failure,
    );
    assert.ok(!result.calls.some(([program]) => program === 'pnpm'));
    return result;
  }
  const success = check({}, false);
  assert.equal(success.exports, 'RELEASE_VERSION=' + version);
  assert.match(success.stdout, /Reverified published base/);
  assert.ok(
    success.calls.some(
      ([program, path]) =>
        program === 'fetch' && path === published.dist.tarball,
    ),
  );
  const wrongDigest = 'sha256:' + '0'.repeat(64);
  const mismatched = check({
    ...responses({ artifacts: [{ ...artifact, digest: wrongDigest }] }),
    [api + 'git/tags/' + oid]: {
      ...tag,
      message: tag.message.replace(record.digest, wrongDigest),
    },
  });
  assert.match(mismatched.stderr, /differs from GitHub artifact/);
  for (const altered of [
    steps.slice(1),
    [...steps, steps[2]],
    steps.toReversed(),
    [
      ...steps,
      { name: 'Another failure', status: 'completed', conclusion: 'failure' },
    ],
    ...steps.map((step, index) =>
      steps.with(index, {
        ...step,
        conclusion: index < 3 ? 'failure' : 'success',
      }),
    ),
  ]) {
    const { calls, stderr } = check({
      [jobs]: page('jobs', [plan, { ...job, steps: altered }]),
    });
    assert.match(stderr, /Resume delivery/);
    assert.ok(!calls.some(([program]) => program === 'fetch'));
  }
  for (const patch of [
    { [jobs]: page('jobs', [job]) },
    { [jobs]: page('jobs', [{ ...plan, conclusion: 'failure' }, job]) },
    { [api + 'commits/' + base + '/pulls']: [] },
    { ...responses({ artifacts: [{ ...artifact, expired: true }] }) },
    { ...responses({ artifacts: [{ ...artifact, id: 100 }] }) },
    {
      [api + 'git/tags/' + oid]: {
        ...tag,
        message: tag.message.replace(integrity, integrityOf('other')),
      },
    },
    {
      [api + 'git/ref/tags/' + tag.tag]: {
        object: { type: 'commit', sha: oid },
      },
    },
    {
      registry: {
        ...registry,
        versions: { [prior]: { ...published, bin: pkg.bin } },
      },
    },
    { archive: 'changed' },
  ])
    assert.equal(check(patch).exports, '');
});
