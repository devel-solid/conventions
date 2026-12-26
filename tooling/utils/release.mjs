import { globSync, readFileSync } from 'node:fs';
import { verifyAnnotation } from './tags.mjs';
import assert from 'node:assert/strict';

export const PACKAGE_NAME = '@devel-solid/conventions';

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
export function livePackage({ glob = globSync, read = readFileSync } = {}) {
  const paths = glob('**/package.json', {
    exclude: ['**/node_modules/**', 'dist/**', '.git/**', '.tmp/**'],
  });
  assert.deepEqual(
    paths,
    ['package.json'],
    'Expected only the root package.json',
  );
  const pkg = JSON.parse(read('package.json', 'utf8'));
  assert.ok(
    pkg?.name === PACKAGE_NAME && !pkg.private && pkg.bin?.conventions,
    'Expected the public CLI at the root',
  );
  components(pkg.version);
  return pkg;
}

export function packageAt(revision, git) {
  assert.match(revision, sha, 'Expected a full commit SHA');
  // The published base may predate the move of the CLI to the root.
  try {
    const files = git([
      'ls-tree',
      '-r',
      '--name-only',
      '-z',
      revision,
      '--',
      'package.json',
      'packages',
    ]).split('\0');
    assert.equal(files.filter((file) => file === 'package.json').length, 1);
    const manifests = files
      .filter(
        (file) =>
          file === 'package.json' ||
          /^packages\/[^/]+\/package\.json$/u.test(file),
      )
      .map((file) => JSON.parse(git(['show', revision + ':' + file])));
    const matches = manifests.filter((pkg) => pkg.name === PACKAGE_NAME);
    assert.ok(matches.length === 1 && !matches[0].private);
    assert.ok(
      manifests.every((pkg) => pkg === matches[0] || pkg.private === true),
    );
    components(matches[0].version);
    return matches[0];
  } catch (cause) {
    throw new Error('Expected exactly one valid public CLI at ' + revision, {
      cause,
    });
  }
}

export function versionAt(revision, git) {
  return packageAt(revision, git).version;
}

export function checkVersion({ base, head, target }, git, worktree) {
  assert.ok(target, 'Expected release version');
  assert.notEqual(base, 'worktree', 'Expected the main commit');
  const before = versionAt(base, git);
  const after = head === 'worktree' ? worktree.version : versionAt(head, git);
  assert.ok(increases(before, after), 'Release must advance main');
  assert.equal(after, target, `Expected release ${target}, found ${after}`);
  return { base, head, before, after };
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
