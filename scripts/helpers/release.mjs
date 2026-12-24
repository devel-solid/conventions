import * as fs from 'node:fs';
import { verifyAnnotation } from './tags.mjs';
import assert from 'node:assert/strict';
import { PACKAGE_NAME } from '../../src/cli/helpers/product.mjs';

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

export function increases(before, after) {
  const base = components(before),
    next = components(after);
  const index = next.findIndex((part, i) => part !== base[i]);
  if (index < 0) return false;
  assert.ok(
    next[index] > base[index],
    `Version regression: ${before} -> ${after}`,
  );
  return true;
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
export function versionAt(revision, git, io = fs) {
  let source;
  if (revision === 'worktree') {
    assert.ok(io.lstatSync('package.json').isFile(), 'Unsafe package.json');
    source = io.readFileSync('package.json', 'utf8');
  } else {
    assert.match(revision, sha, 'Expected a full commit SHA');
    source = git(['show', revision + ':package.json']);
  }
  const pkg = JSON.parse(source);
  assert.equal(pkg?.name, PACKAGE_NAME, 'Unexpected package.json identity');
  return pkg.version;
}

export function checkVersion(args, git, io) {
  const [base, head, target] = args;
  assert.ok(args.length === 3 && target, 'Expected BASE HEAD VERSION');
  assert.notEqual(base, 'worktree', 'Expected the main commit');
  const before = versionAt(base, git, io);
  const after = versionAt(head, git, io);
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
  const publish = jobs.filter((job) => job.name === 'Publish to npm');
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
