import { releaseEvidence, remoteTags } from './tags.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { PACKAGE_NAME } from '../../src/helpers/product.mjs';
import { components, versionAt } from './release.mjs';
import { git } from './checkout.mjs';

export function workflow() {
  const env = process.env;
  const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
  const commit = env.GITHUB_SHA;
  assert.equal(git(['rev-parse', 'HEAD']), commit);
  assert.equal(name, PACKAGE_NAME);
  assert.equal(version, versionAt(commit, git));
  return {
    env,
    event,
    candidate: { name, version, commit, integrity: env.RELEASE_INTEGRITY },
    git,
    github(path) {
      return JSON.parse(
        execFileSync(
          'gh',
          ['api', 'repos/' + env.GITHUB_REPOSITORY + '/' + path],
          { encoding: 'utf8' },
        ),
      );
    },
    output(key, value, file = env.GITHUB_OUTPUT) {
      appendFileSync(file, `${key}=${value}\n`);
    },
    summary(message) {
      console.log(message);
      appendFileSync(env.GITHUB_STEP_SUMMARY, message + '\n');
    },
  };
}

export function integrityOf(bytes) {
  return 'sha512-' + createHash('sha512').update(bytes).digest('base64');
}

export async function registryState() {
  const response = await fetch(
    'https://registry.npmjs.org/@devel-solid%2fconventions',
    {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    },
  );
  assert.ok(response.ok, `Registry lookup failed: ${response.status}`);
  const metadata = await response.json();
  assert.equal(metadata.name, PACKAGE_NAME);
  const { versions } = metadata;
  assert.ok(
    versions && typeof versions === 'object' && !Array.isArray(versions),
    'Missing registry versions',
  );
  return metadata;
}

export function artifactName({ attempt, version, base, tree, integrity }) {
  components(version);
  assert.ok(Number.isSafeInteger(attempt) && attempt > 0);
  for (const sha of [base, tree]) assert.match(sha, /^[a-f0-9]{40}$/u);
  assert.match(integrity, /^sha512-[A-Za-z0-9+/]{86}==$/u);
  const digest = Buffer.from(integrity.slice(7), 'base64').toString(
    'base64url',
  );
  return `conventions-${attempt}-${version}-${base}-${tree}-${digest}.tgz`;
}

export function checkTag({ version, commit, integrity, evidence }, git) {
  components(version);
  assert.match(commit, /^[a-f0-9]{40}$/u);
  assert.match(integrity, /^sha512-[A-Za-z0-9+/]{86}==$/u);
  const tags = remoteTags(git);
  const oid = tags.get(version);
  if (oid) {
    // Read the actual advertised tag object, independent of local ref names.
    const annotation = git(['cat-file', 'tag', oid]);
    assert.ok(
      annotation.startsWith(
        `object ${commit}\ntype commit\ntag conventions-v${version}\n`,
      ),
      'Release tag must identify this exact commit and version',
    );
    const lines = annotation
      .split('\n')
      .filter((line) => line.startsWith('Integrity:'));
    assert.deepEqual(
      lines,
      ['Integrity: ' + integrity],
      'Expected exactly one matching Integrity line',
    );
    assert.deepEqual(
      releaseEvidence(annotation),
      evidence,
      'Release tag differs from the validated PR artifact',
    );
  }
  return { exists: Boolean(oid), versions: [...tags.keys()] };
}
