import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page } from '../archive.mjs';
import { publicationJobs, recovery } from '../publication.mjs';
import { workflow, base, oid, prior, version, api } from './workflow.mjs';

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
  const { plan, job } = publicationJobs(base);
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
      tagged = '',
      metadata = registry,
    } = changes;
    const data = {
      [`${api}actions/workflows/publish.yml/runs?branch=main&event=push&head_sha=${base}`]:
        page('workflow_runs', [run]),
      [api + 'actions/runs/7/attempts/1/jobs']: page('jobs', [plan, publish]),
      ['git rev-parse refs/tags/conventions-v' + prior]: oid,
      [api + 'git/tags/' + oid]: tag,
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
    { metadata: { ...registry, 'dist-tags': { latest: '1.0.0' } } },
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

test('ci:version reports a recovered base and never uploads or writes the tag', (t) => {
  const { invoke, pr, pkg } = workflow(t);
  const { data, responses, published } = recovery();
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
  const removed = responses({ artifacts: [] });
  const result = check(removed, false);
  assert.equal(result.exports, 'RELEASE_VERSION=' + version);
  assert.match(result.stdout, /Reverified published base/);
  assert.ok(
    result.calls.some(
      ([tool, url]) => tool === 'fetch' && url === published.dist.tarball,
    ),
  );
  assert.ok(
    result.calls.every(
      ([tool, cmd, flag]) =>
        tool !== 'git' ||
        ['rev-parse', 'ls-tree', 'show', 'merge-base'].includes(cmd) ||
        (cmd === 'tag' && flag === '--list'),
    ),
  );
  assert.equal(check({ ...removed, archive: 'changed' }).exports, '');
});
