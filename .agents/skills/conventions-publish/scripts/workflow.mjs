import { artifactName, resolveArtifact, verifyDownload } from './artifact.mjs';
import { checkTag, ensureTag } from './release-tag.mjs';
import {
  shouldUpload,
  uploadRuledOut,
  uploadOutcome,
} from './verify-published.mjs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { regular } from './lib.mjs';
import { appendFileSync, readFileSync, readdirSync, renameSync } from 'node:fs';

import { join } from 'node:path';
import { PACKAGE_NAME } from '../../../../src/product.mjs';
import { increases, requireUnused, planPush } from './release.mjs';

const env = process.env;
const git = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
const output = (file, key, value) => appendFileSync(file, `${key}=${value}\n`);
const versionAt = (sha) => {
  assert.match(sha, /^[0-9a-f]{40}$/u);
  const manifest = JSON.parse(git(['show', sha + ':package.json']));
  assert.equal(manifest.name, PACKAGE_NAME);
  return manifest.version;
};

async function registryState() {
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
  return metadata;
}

assert.equal(git(['rev-parse', 'HEAD']), env.GITHUB_SHA);
assert.equal(pkg.name, PACKAGE_NAME);
assert.equal(pkg.version, versionAt(env.GITHUB_SHA));

function github(path) {
  return JSON.parse(
    execFileSync('gh', ['api', 'repos/' + env.GITHUB_REPOSITORY + '/' + path], {
      encoding: 'utf8',
    }),
  );
}

const candidate = {
  version: pkg.version,
  commit: env.GITHUB_SHA,
  integrity: env.RELEASE_INTEGRITY,
};

switch (process.argv[2]) {
  case 'plan': {
    const pr = planPush(env, event, versionAt, (sha) =>
      github('commits/' + sha + '/pulls'),
    );
    git(['merge-base', '--is-ancestor', event.before, event.after]);
    if (pr) {
      const artifact = resolveArtifact(
        pr,
        {
          repository: env.GITHUB_REPOSITORY,
          version: pkg.version,
          base: event.before,
          tree: git(['rev-parse', 'HEAD^{tree}']),
        },
        github,
      );
      output(env.GITHUB_OUTPUT, 'artifact', JSON.stringify(artifact));
      console.log(
        `PR #${pr.number}, run ${artifact.runId}, attempt ${artifact.attempt}, artifact ${artifact.artifactId}`,
      );
    }
    output(env.GITHUB_OUTPUT, 'publish', Boolean(pr));
    break;
  }
  case 'version': {
    assert.equal(env.GITHUB_EVENT_NAME, 'pull_request');
    const pr = event.pull_request;
    const changed = increases(versionAt(pr.base.sha), pkg.version);
    if (changed) {
      assert.equal(
        pr.head.repo.full_name,
        env.GITHUB_REPOSITORY,
        'Release branches must belong to this repository',
      );
      const tag = git(['tag', '--list', 'conventions-v' + pkg.version]);
      requireUnused(pkg.version, await registryState(), Boolean(tag));
    }
    output(env.GITHUB_OUTPUT, 'release', changed);
    output(env.GITHUB_ENV, 'RELEASE_VERSION', pkg.version);
    break;
  }
  case 'inspect': {
    const { validate, verifyPack } = await import('./check.mjs');
    const archive = join(
      env.RUNNER_TEMP,
      `devel-solid-conventions-${env.RELEASE_VERSION}.tgz`,
    );
    const { candidate } = validate('.', { archive });
    const packed = JSON.parse(
      readFileSync(join(env.RUNNER_TEMP, 'pack.json'), 'utf8'),
    );
    verifyPack(packed, candidate, archive);
    const name = artifactName({
      attempt: Number(env.GITHUB_RUN_ATTEMPT),
      version: candidate.version,
      base: event.pull_request.base.sha,
      tree: git(['rev-parse', 'HEAD^{tree}']),
      integrity: candidate.integrity,
    });
    const file = join(env.RUNNER_TEMP, name);
    renameSync(archive, file);
    output(env.GITHUB_OUTPUT, 'archive', file);
    output(
      env.GITHUB_OUTPUT,
      'digest',
      createHash('sha256').update(readFileSync(file)).digest('hex'),
    );
    const evidence = `Inspected ${candidate.name}@${candidate.version} at ${env.GITHUB_SHA} with ${candidate.integrity}`;
    console.log(evidence);
    appendFileSync(env.GITHUB_STEP_SUMMARY, `${evidence}\n`);
    break;
  }
  case 'prepare': {
    const artifact = JSON.parse(env.PR_ARTIFACT);
    const directory = join(env.RUNNER_TEMP, 'pr-release');
    const files = readdirSync(directory);
    assert.equal(files.length, 1, 'Expected a single downloaded PR artifact');
    const file = join(directory, files[0]);
    regular(file);
    verifyDownload(readFileSync(file), artifact);
    const archive = join(
      directory,
      `devel-solid-conventions-${pkg.version}.tgz`,
    );
    renameSync(file, archive);
    candidate.integrity = artifact.integrity;
    output(env.GITHUB_ENV, 'RELEASE_VERSION', pkg.version);
    output(env.GITHUB_ENV, 'RELEASE_ARCHIVE', archive);
    output(env.GITHUB_ENV, 'RELEASE_INTEGRITY', candidate.integrity);
    const evidence = `Verified PR artifact ${artifact.artifactId} from run ${artifact.runId} attempt ${artifact.attempt} for ${pkg.name}@${pkg.version} at ${env.GITHUB_SHA} with ${candidate.integrity}`;
    console.log(evidence);
    appendFileSync(env.GITHUB_STEP_SUMMARY, evidence + '\n');
    const { exists } = checkTag(candidate, git);
    const registry = await registryState();
    const upload = shouldUpload(
      pkg.version,
      registry,
      exists,
      Number(env.GITHUB_RUN_ATTEMPT),
      (attempt) =>
        uploadRuledOut(
          github(`actions/runs/${env.GITHUB_RUN_ID}/attempts/${attempt}/jobs`),
          env.GITHUB_SHA,
        ),
    );
    if (upload) ensureTag(candidate, git);
    else assert.ok(exists, 'Cannot verify delivery without a release tag');
    output(env.GITHUB_OUTPUT, 'upload', upload);
    break;
  }
  case 'upload': {
    // A completed read-only step is distinct from an interrupted job that
    // skipped this step entirely, even if the tag was already created.
    if (env.UPLOAD_ALLOWED === 'false') {
      console.log('Read-only recovery. Checking the existing release.');
      break;
    }
    assert.equal(env.UPLOAD_ALLOWED, 'true', 'Missing upload decision');
    assert.equal(
      'sha512-' +
        createHash('sha512')
          .update(readFileSync(env.RELEASE_ARCHIVE))
          .digest('base64'),
      candidate.integrity,
    );
    const { status, stdout, stderr } = spawnSync(
      'pnpm',
      [
        'publish',
        env.RELEASE_ARCHIVE,
        '--access',
        'public',
        '--ignore-scripts',
        '--no-git-checks',
        '--publish-wait-timeout',
        '300000',
      ],
      { encoding: 'utf8' },
    );
    const log = stdout + '\n' + stderr;
    const outcome = uploadOutcome(status, log);
    if (outcome === 'rejected') {
      output(env.GITHUB_OUTPUT, 'rejected', true);
      throw new Error('npm rejected the upload. Check Trusted Publishing.');
    }
    if (outcome === 'unknown')
      console.warn(
        '::warning::Upload outcome unknown. Verifying without a second upload.',
      );
    if (outcome === 'timeout')
      console.warn('::warning::Upload accepted. Availability pending.');
    break;
  }
  case 'confirm': {
    assert.ok(
      checkTag(candidate, git).exists,
      'Missing remote tag after verification',
    );
    appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      `Verified conventions-v${pkg.version} at ${env.GITHUB_SHA}.\n`,
    );
    break;
  }
  default:
    throw new Error('Unknown workflow step');
}
