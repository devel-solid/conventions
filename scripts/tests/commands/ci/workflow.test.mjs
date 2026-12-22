import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { fixture } from '../../fixture.mjs';
import { completeArchive, tar } from '../../archive.mjs';
import { artifactName, integrityOf } from '../../../helpers/ci.mjs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const version = '1.0.2',
  prior = '1.0.1',
  name = pkg.name;
const base = 'a'.repeat(40),
  tree = 'b'.repeat(40),
  head = 'c'.repeat(40),
  oid = 'd'.repeat(40),
  commit = 'e'.repeat(40);
const repository = 'devel-solid/conventions',
  repo = { full_name: repository };
const archive = 'inspected tarball',
  integrity = integrityOf(archive);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const evidence = {
  pr: 32,
  base,
  head,
  tree,
  runId: 42,
  attempt: 2,
  artifactId: 99,
  digest: 'sha256:' + digest(archive),
};
const selected = { ...evidence, integrity };
const ref = 'refs/heads/main',
  push = { ref, before: base, after: commit, forced: false };
const pr = {
  number: 32,
  base: { ref: 'main', sha: base, repo },
  head: { repo, sha: head },
  merge_commit_sha: commit,
  merged_at: '2026-11-21',
};
const success = { status: 'completed', conclusion: 'success' };
const registry = {
  name,
  versions: { [prior]: { dist: { integrity } } },
  'dist-tags': { latest: prior },
};
const url = 'https://registry.npmjs.org/';

function workflow(t, installed = false) {
  const { run, write, root } = fixture(t);
  if (!installed) {
    renameSync(join(root, 'node_modules'), join(root, 'unused'));
    write('pnpm-workspace.yaml', 'verifyDepsBeforeRun: error\n');
  }
  const read = (file) => readFileSync(join(root, file), 'utf8').trim();
  function invoke(command, options = {}, failure = false) {
    const {
      env,
      event = push,
      data,
      release = version,
      manifest = pkg,
    } = options;
    write(
      'package.json',
      JSON.stringify({ ...manifest, scripts: pkg.scripts, version: release }),
    );
    write('event', JSON.stringify(event));
    for (const file of ['output', 'env', 'calls']) write(file, '');
    write(
      'responses',
      JSON.stringify({
        'git rev-parse HEAD': commit,
        'git rev-parse HEAD^{tree}': tree,
        ['git show ' + commit + ':package.json']: { name, version: release },
        ['git show ' + base + ':package.json']: { name, version: prior },
        ['git merge-base --is-ancestor ' + base + ' ' + commit]: '',
        registry,
        archive,
        ...data,
      }),
    );
    const result = run('ci:' + command, [], {
      bootstrap: command !== 'inspect',
      mock: join(import.meta.dirname, 'tools.mjs'),
      env: {
        GITHUB_EVENT_PATH: 'event',
        GITHUB_ENV: 'env',
        GITHUB_OUTPUT: 'output',
        GITHUB_STEP_SUMMARY: 'summary',
        GITHUB_REPOSITORY: repository,
        GITHUB_EVENT_NAME: 'push',
        GITHUB_REF: ref,
        GITHUB_REF_PROTECTED: 'true',
        GITHUB_SHA: commit,
        GITHUB_RUN_ATTEMPT: '1',
        GITHUB_RUN_ID: '12',
        RUNNER_TEMP: root,
        PR_ARTIFACT: JSON.stringify(selected),
        RELEASE_VERSION: release,
        RELEASE_INTEGRITY: integrity,
        PNPM_CONFIG_REGISTRY: url,
        ...env,
      },
    });
    assert.ifError(result.error);
    assert.equal(result.status, failure ? 1 : 0, command + ' ' + result.stderr);
    const calls = read('calls')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    return { ...result, output: read('output'), exports: read('env'), calls };
  }
  return { invoke, write, root };
}
const api = 'gh api repos/' + repository + '/';
const page = (key, items) => ({ [key]: items, total_count: items.length });

test('pinned tools precede CI commands and PR checks precede packaging', () => {
  const read = (file) =>
    parse(readFileSync('.github/workflows/' + file + '.yml', 'utf8'));
  const node = read('node'),
    release = read('publish');
  const { package: build } = node.jobs,
    { plan, publish } = release.jobs;
  for (const job of [build, plan, publish])
    assert.equal(job.steps[1].uses, './.github/actions/setup-tools');
  const action = parse(
    readFileSync('.github/actions/setup-tools/action.yml', 'utf8'),
  );
  const tools = action.runs.steps.at(-1);
  assert.equal(tools.run, 'pnpm run dev:verify-tools');
  const key = 'PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN';
  for (const scope of [tools, build.steps[2], release])
    assert.equal(scope.env[key], 'false');
  for (const scope of [node, build, ...build.steps.slice(3)])
    assert.equal(scope.env?.[key], undefined);
  assert.match(
    build.steps.map((s) => s.run).join('\n'),
    /ci:version\s+pnpm ci --prod=false\s+pnpm run dev:check\s+pnpm run dev:build\s+pnpm run ci:inspect/,
  );
});

test('a PR needs a verified base and an unoccupied numeric increase', (t) => {
  const { invoke } = workflow(t);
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
      'version',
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

test('inspection packs without lifecycle scripts and binds outputs to checked bytes', (t) => {
  const { invoke, write, root } = workflow(t, true);
  const { pkg: source, entries } = completeArchive();
  const release = source.version;
  const manifest = { ...source, scripts: { ...pkg.scripts } };
  delete manifest.scripts.prepack;
  for (const entry of entries) {
    if (entry.name === 'package/package.json')
      entry.body = JSON.stringify(manifest);
    else write(entry.name.slice(8), entry.body, entry.mode);
  }
  const bytes = tar(entries),
    checksum = integrityOf(bytes);
  const filename = join(root, 'devel-solid-conventions-' + release + '.tgz');
  const packed = { name, filename, version: release, integrity: checksum };
  const pack = (data, failure) => {
    write(filename.slice(root.length + 1), bytes);
    return invoke(
      'inspect',
      {
        release,
        manifest: source,
        event: { pull_request: pr },
        data: { ['pnpm pack --ignore-scripts --json --out ' + filename]: data },
      },
      failure,
    );
  };
  const file = join(
    root,
    artifactName({
      version: release,
      base,
      tree,
      integrity: checksum,
      attempt: 1,
    }),
  );
  assert.equal(pack(packed).output, `archive=${file}\ndigest=${digest(bytes)}`);
  assert.deepEqual(readFileSync(file), bytes);
  for (const key of Object.keys(packed))
    pack({ ...packed, [key]: 'other' }, true);
});

test('a protected main push selects only the successful validation of that merge', (t) => {
  const { invoke } = workflow(t);
  const candidate = { version, tree, base, attempt: 2, integrity };
  const run = {
    ...success,
    id: 42,
    display_title: 'Validate PR 32',
    pull_requests: [pr],
    path: '.github/workflows/node.yml',
    event: 'pull_request',
    head_sha: head,
    repository: repo,
    head_repository: repo,
    run_number: 7,
    run_attempt: 2,
  };
  const job = { ...success, name: 'package', completed_at: '2026-11-20' };
  const gate = { ...job, name: 'Conventions PR validation' };
  const artifact = {
    id: 99,
    expired: false,
    created_at: job.completed_at,
    digest: selected.digest,
    workflow_run: { id: 42, head_sha: head },
    name: artifactName(candidate),
  };
  function plan(options, failure = true) {
    const {
      pulls = [pr],
      runs = [run],
      jobs = [job, gate],
      artifacts = [artifact],
    } = options;
    const data = {
      [api + 'commits/' + commit + '/pulls']: pulls,
      [`${api}actions/workflows/node.yml/runs?event=pull_request&head_sha=${head}&per_page=100`]:
        page('workflow_runs', runs),
      [api + 'actions/runs/42/attempts/2/jobs']: page('jobs', jobs),
      [api + 'actions/runs/42/artifacts?per_page=100']: page(
        'artifacts',
        artifacts,
      ),
    };
    return invoke('plan', { ...options, data }, failure);
  }
  const old = { ...artifact, name: artifactName({ ...candidate, attempt: 1 }) };
  assert.equal(
    plan({ artifacts: [old, artifact] }, false).output,
    'artifact=' + JSON.stringify(selected),
  );
  plan({ runs: [{ ...run, pull_requests: [] }] }, false);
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
  for (const pulls of [[], [pr, pr]]) plan({ pulls });
  const foreign = { full_name: 'other' };
  for (const change of [
    { merged_at: null },
    { merge_commit_sha: base },
    { base: { ...pr.base, ref: 'other' } },
    { base: { ...pr.base, repo: foreign } },
    { head: { sha: head, repo: foreign } },
  ])
    plan({ pulls: [{ ...pr, ...change }] });
  for (const change of [
    { pull_requests: [{ ...pr, number: 33 }] },
    { head_sha: base },
    { repository: foreign },
    { head_repository: foreign },
    { display_title: 'Validate PR 33' },
    { path: '.github/workflows/publish.yml' },
    { event: 'push' },
    { status: 'queued' },
  ])
    plan({ runs: [{ ...run, ...change }] });
  for (const runs of [
    [],
    [run, run],
    [run, { ...run, run_number: 8, conclusion: 'failure' }],
  ])
    plan({ runs });
  for (const jobs of [
    [job],
    [gate],
    [job, gate, gate],
    [job, { ...gate, completed_at: '2026-11-22' }],
    [{ ...job, conclusion: 'failure' }, gate],
    [job, { ...gate, conclusion: 'cancelled' }],
    [{ ...job, conclusion: 'neutral' }, gate],
    [job, { ...gate, conclusion: 'skipped' }],
    [job, { ...gate, conclusion: null }],
  ])
    plan({ jobs });
  for (const artifacts of [[], [artifact, artifact], [old]])
    plan({ artifacts });
  for (const change of [
    { id: null },
    { expired: true },
    { digest: null },
    { workflow_run: { id: 44, head_sha: head } },
    { workflow_run: { id: 42, head_sha: base } },
    { created_at: '2026-11-22' },
    { name: 'conventions-2-other.tgz' },
  ])
    plan({ artifacts: [{ ...artifact, ...change }] });
  for (const change of [{ base: head }, { tree: head }, { version: '2.0.0' }])
    plan({
      artifacts: [
        { ...artifact, name: artifactName({ ...candidate, ...change }) },
      ],
    });
});

const tag = 'conventions-v' + version,
  listing = oid + '\trefs/tags/' + tag;
const message = `Conventions ${version}\n\nIntegrity: ${integrity}\nRelease: ${JSON.stringify(evidence)}`;
const annotation = `object ${commit}\ntype commit\ntag ${tag}\ntagger Bot\n\n${message}`;
const readTag = 'git cat-file tag ' + oid;
const tagged = { list: listing, [readTag]: annotation };

test('preparation verifies both hashes and binds the original archive to one tag', (t) => {
  const { invoke, write, root } = workflow(t);
  const file = 'pr-release/devel-solid-conventions-' + version + '.tgz';
  write(file, archive);
  for (const change of [
    { integrity: integrityOf('other') },
    { digest: 'sha256:' + digest('other') },
    { base: head },
    { tree: head },
    { artifactId: null },
  ])
    invoke(
      'prepare',
      { env: { PR_ARTIFACT: JSON.stringify({ ...selected, ...change }) } },
      true,
    );
  const { calls, output, exports } = invoke('prepare', {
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
  const env = { RELEASE_EVIDENCE: JSON.stringify(evidence) };
  invoke('confirm', { env, data: tagged });
  invoke('confirm', { env }, true);
  const changed = { ...tagged, [readTag]: annotation.replace(head, base) };
  invoke('confirm', { env, data: changed }, true);
  const mismatch = invoke('prepare', { data: changed }, true);
  assert.match(mismatch.stderr, /differs from the validated PR artifact/);
  assert.ok(mismatch.calls.every(([, op]) => !['-c', 'push'].includes(op)));
  assert.match(
    invoke('prepare', { data: { tag: ' ' } }, true).stderr,
    /unconfirmed/,
  );
  assert.match(
    invoke(
      'prepare',
      { data: { list: listing.replace(version, '1.1.0') } },
      true,
    ).stderr,
    /regression/,
  );
});

test('recovery needs proof that every earlier attempt skipped or rejected upload', (t) => {
  const { invoke, write } = workflow(t);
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
    const result = invoke('prepare', { env, data: responses }, failure);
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
  const wrong = history('skipped');
  wrong.jobs[0].head_sha = base;
  for (const attempt of [
    duplicate,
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

test('upload never rebuilds and distinguishes rejection from uncertain outcomes', (t) => {
  const { invoke, write } = workflow(t);
  const file = write('release.tgz', archive);
  function upload(status, stderr, allowed = 'true', failure = false) {
    const env = { UPLOAD_ALLOWED: allowed, RELEASE_ARCHIVE: file };
    const data = { publish: { status, stdout: '', stderr } };
    const result = invoke('upload', { env, data }, failure);
    const calls = result.calls.filter(([tool]) => tool === 'pnpm');
    assert.equal(calls.length, allowed === 'true' ? 1 : 0);
    if (calls.length)
      assert.deepEqual(calls[0], [
        'pnpm',
        'publish',
        file,
        '--access',
        'public',
        '--ignore-scripts',
        '--no-git-checks',
        '--publish-wait-timeout',
        '300000',
      ]);
    return result;
  }
  assert.match(upload(1, '', 'false').stdout, /Read-only/);
  assert.equal(upload(0, '').output, '');
  const timeout = 'ERR_PNPM_PUBLISH_AVAILABILITY_TIMEOUT';
  assert.match(upload(1, timeout).stderr, /accepted/);
  assert.equal(
    upload(1, 'PUT registry - 403 Forbidden', 'true', true).output,
    'rejected=true',
  );
  for (const [status, log] of [
    [1, timeout + '_OTHER'],
    [1, 'GET registry - 403 Forbidden'],
    [1, 'E403'],
    [1, 'ERR_PNPM_PUBLISH_AVAILABILITY_CHECK_FAILED'],
    [1, ''],
    [null, timeout],
    [null, 'connection reset'],
  ])
    assert.match(upload(status, log).stderr, /unknown/);
  write('release.tgz', 'changed');
  const result = invoke(
    'upload',
    { env: { UPLOAD_ALLOWED: 'true', RELEASE_ARCHIVE: file } },
    true,
  );
  assert.ok(result.calls.every(([command]) => command !== 'pnpm'));
});

test('verification retries only transient reads, checks metadata and downloads exact bytes', (t) => {
  const { invoke } = workflow(t);
  const tarball = url + 'fixture.tgz';
  const { license, bin } = pkg;
  const metadata = {
    name,
    version,
    license,
    bin,
    dist: { integrity, tarball },
  };
  const target = name + '@' + version;
  const view = ['pnpm', 'view', target, '--json', '--registry', url];
  function verify(data = {}, failure = false, changes = {}) {
    const { calls } = invoke(
      'verify',
      { data: { [view.join(' ')]: { ...metadata, ...changes }, ...data } },
      failure,
    );
    return calls;
  }
  const get = ['fetch', tarball],
    wait = ['wait', 10000];
  assert.deepEqual(verify(), [view, get]);
  for (const code of [
    'ERR_PNPM_PACKAGE_NOT_FOUND',
    'ERR_PNPM_FETCH_503',
    'ERR_PNPM_FETCH_429',
    'ETIMEDOUT',
  ])
    assert.deepEqual(verify({ errors: [code], statuses: [404] }), [
      view,
      wait,
      view,
      get,
      wait,
      view,
      get,
    ]);
  const missing = Array(6).fill('E404');
  assert.deepEqual(
    verify({ errors: missing }, true),
    missing.flatMap((_, i) => (i ? [wait, view] : [view])),
  );
  for (const code of ['E403', 'ERR_PNPM_FETCH_401', 'ENOENT'])
    assert.deepEqual(verify({ errors: [code] }, true), [view]);
  for (const changes of [
    { name: 'other' },
    { version: prior },
    { license: 'other' },
    { bin: {} },
    { dist: { integrity: 'other', tarball } },
    { dist: { integrity, tarball: 'https://example.org/file.tgz' } },
  ])
    assert.deepEqual(verify({}, true, changes), [view]);
  assert.deepEqual(verify({ archive: 'corrupt' }, true), [view, get]);
  assert.deepEqual(verify({ statuses: [403] }, true), [view, get]);
});
