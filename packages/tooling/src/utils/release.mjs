import { execFileSync } from 'node:child_process';
import { verifyAnnotation } from './tags.mjs';
import { PUBLISH_JOB } from './workflow-labels.mjs';
import assert from 'node:assert/strict';

export const PACKAGE_NAME = '@devel-solid/conventions';

export function getCliFilter() {
  return ['--filter', PACKAGE_NAME, '--fail-if-no-match'];
}

export function components(version) {
  assert.match(
    version,
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u,
    'Expected a numeric X.Y.Z release',
  );
  const parts = version.split('.').map(Number);
  assert.ok(
    parts.every(Number.isSafeInteger),
    'Version component out of range',
  );
  return parts;
}

export function compareVersions(left, right) {
  const a = components(left),
    b = components(right);
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export function increases(before, after) {
  const delta = compareVersions(after, before);
  assert.ok(delta >= 0, `Version regression: ${before} -> ${after}`);
  return delta > 0;
}

export async function registryRead(url) {
  assert.equal(
    new URL(url).origin,
    'https://registry.npmjs.org',
    'Unexpected registry',
  );
  const response = await fetch(url, {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  if (response.ok) return response;
  await response.body?.cancel();
  const { status } = response;
  throw Object.assign(new Error(`Registry request failed (${status})`), {
    retryable: [404, 429].includes(status) || status >= 500,
  });
}

export function requireUnused(version, registry, tagged) {
  assert.equal(registry.name, PACKAGE_NAME);
  const versions = Array.isArray(registry.versions)
    ? registry.versions
    : Object.keys(registry.versions ?? {});
  assert.ok(versions.length, 'Missing registry versions');
  assert.ok(
    !tagged && !versions.includes(version),
    `Occupied release: ${version}`,
  );
  assert.ok(
    increases(registry['dist-tags']?.latest, version),
    'Candidate must advance latest',
  );
}

const sha = /^[0-9a-f]{40}$/u;
export function livePackage(
  pnpm = (args) => execFileSync('pnpm', args, { encoding: 'utf8' }),
) {
  const matches = JSON.parse(
    pnpm([
      ...getCliFilter(),
      'pkg',
      'get',
      'name',
      'version',
      'private',
      'license',
      'bin',
      'publishConfig',
      '--json',
    ]),
  );
  assert.deepEqual(
    Object.keys(matches),
    [PACKAGE_NAME],
    'Expected exactly one CLI package',
  );
  const pkg = matches[PACKAGE_NAME];
  assert.ok(
    pkg?.name === PACKAGE_NAME && !pkg.private && pkg.bin?.conventions,
    'Expected the public CLI',
  );
  components(pkg.version);
  return pkg;
}

export function versionAt(revision, git) {
  assert.match(revision, sha, 'Expected a full commit SHA');
  // Resolve the same public identity on both sides of the workspace migration.
  const files = git([
    'ls-tree',
    '-r',
    '--name-only',
    '-z',
    revision,
    '--',
    'package.json',
    'packages',
  ]);
  const matches = files
    .split('\0')
    .filter((file) => /^(?:packages\/[^/]+\/)?package\.json$/u.test(file))
    .map((file) => JSON.parse(git(['show', revision + ':' + file])))
    .filter((pkg) => pkg?.name === PACKAGE_NAME);
  assert.ok(
    matches.length === 1 && !matches[0].private,
    'Expected exactly one public CLI at ' + revision,
  );
  return matches[0].version;
}

export function checkVersion(args, git, worktree) {
  const [base, head, target] = args;
  assert.ok(args.length === 3 && target, 'Expected BASE HEAD VERSION');
  assert.notEqual(base, 'worktree', 'Expected the main commit');
  const before = versionAt(base, git);
  const after = head === 'worktree' ? worktree.version : versionAt(head, git);
  assert.ok(increases(before, after), 'Release must advance main');
  assert.equal(after, target, `Expected release ${target}, found ${after}`);
  return { base, head, before, after };
}

// The tag exists before upload. Check the exact push attempt before reading npm.
export function requirePublication(base, github) {
  assert.match(base, sha);
  const runs = github(
    `actions/workflows/publish.yml/runs?branch=main&event=push&head_sha=${base}`,
  );
  const [run] = runs.workflow_runs;
  assert.ok(
    runs.total_count === 1 &&
      runs.workflow_runs.length === 1 &&
      run.path === '.github/workflows/publish.yml' &&
      run.event === 'push' &&
      run.head_branch === 'main' &&
      run.head_sha === base &&
      run.status === 'completed' &&
      run.conclusion === 'success' &&
      Number.isSafeInteger(run.id) &&
      run.id > 0 &&
      Number.isSafeInteger(run.run_attempt) &&
      run.run_attempt > 0,
    `Expected one successful publication workflow for main at ${base}. Resume delivery first.`,
  );
  const { jobs, total_count } = github(
    `actions/runs/${run.id}/attempts/${run.run_attempt}/jobs`,
  );
  const publish = jobs.filter((job) => job.name === PUBLISH_JOB);
  assert.ok(
    jobs.length === total_count &&
      publish.length === 1 &&
      publish[0].head_sha === base &&
      publish[0].status === 'completed' &&
      publish[0].conclusion === 'success',
    `Missing successful npm publication for main at ${base}. Resume delivery first.`,
  );
}

export function verifyBase(base, main, oid, latest, integrity, github) {
  assert.equal(
    main,
    latest,
    'Main and npm latest differ. Reconcile the pending release first.',
  );
  assert.match(
    integrity,
    /^sha512-[A-Za-z0-9+/]{86}==$/u,
    'Missing npm integrity',
  );
  assert.match(oid, sha, 'Missing remote release tag. Reconcile delivery.');
  return verifyAnnotation(
    base,
    main,
    oid,
    integrity,
    github('git/tags/' + oid),
  );
}
