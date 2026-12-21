import assert from 'node:assert/strict';
import { increases, requireUnused } from './release.mjs';
import { repo, sha } from './tools.mjs';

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

export function verifyAnnotation(base, main, oid, integrity, tag) {
  assert.ok(
    tag.sha === oid &&
      tag.tag === 'conventions-v' + main &&
      tag.object?.type === 'commit' &&
      tag.object.sha === base,
    `Expected annotated release tag for ${main} at ${base}`,
  );
  assert.deepEqual(
    tag.message.split('\n').filter((line) => line.startsWith('Integrity:')),
    ['Integrity: ' + integrity],
    'Tag and npm integrity differ',
  );
  return { commit: base, tag: tag.tag, integrity };
}

export async function validatePullRequest(
  pr,
  version,
  { git, versionAt, github, registryState },
) {
  assert.equal(pr.base.ref, 'main');
  assert.equal(pr.base.repo.full_name, repo);
  assert.equal(
    pr.head.repo.full_name,
    repo,
    'Release branches must belong to this repository',
  );
  const base = pr.base.sha;
  const main = versionAt(base);
  assert.ok(increases(main, version), 'Release must advance main');
  requirePublication(base, github);
  const registry = await registryState();
  const oid = git(['rev-parse', 'refs/tags/conventions-v' + main]);
  verifyBase(
    base,
    main,
    oid,
    registry['dist-tags']?.latest,
    registry.versions?.[main]?.dist?.integrity,
    github,
  );
  const tag = git(['tag', '--list', 'conventions-v' + version]);
  requireUnused(version, registry, Boolean(tag));
}
