import { readArgs } from '../utils/arguments.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';
import { workflow } from '../utils/ci.mjs';
import { integrityOf } from '../utils/release.mjs';
import { NPM_REGISTRY, PACKAGE_URL } from '../utils/registry.mjs';

function rejected(log, { name, version }) {
  if (/\bERR_PNPM_PUBLISH_AVAILABILITY_/u.test(log)) return false;
  const writes = log.match(/\bPUT\b/giu) ?? [];
  const targets = log
    .split(/\r?\n/u)
    .filter((line) => line.includes('📦') && line.includes('→'));
  const identity = name + '@' + version;
  if (
    targets.length &&
    (targets.length !== 1 ||
      !targets[0].trimEnd().endsWith(`📦 ${identity} → ${NPM_REGISTRY}`))
  )
    return false;

  if (writes.length) {
    if (writes.length !== 1 || /Failed to publish package/u.test(log))
      return false;
    const match = /^[ \t]*PUT (\S+) - (?:401|403)(?:\s|$)/mu.exec(log);
    return match?.[1].replace('%2F', '%2f') === PACKAGE_URL;
  }

  // pnpm can report the effective registry and the rejected package separately.
  const failures = log.split('Failed to publish package ');
  if (
    targets.length !== 1 ||
    failures.length !== 2 ||
    !/\bERR_PNPM_FAILED_TO_PUBLISH\b/u.test(failures[0])
  )
    return false;
  const match =
    /^(\S+) \(status (?:401 Unauthorized|403 Forbidden)\)(?=:|\r?\n|$)/u.exec(
      failures[1],
    );
  return match?.[1] === identity;
}

readArgs();
const { env, candidate, output } = workflow();
// Keep a completed read-only step distinguishable from a skipped upload.
if (env.UPLOAD_ALLOWED === 'false')
  console.log('Read-only recovery. Checking the existing release.');
else {
  assert.equal(env.UPLOAD_ALLOWED, 'true', 'Missing upload decision');
  assert.equal(
    env.PNPM_CONFIG_REGISTRY,
    NPM_REGISTRY,
    'Unexpected publish registry',
  );
  assert.equal(
    integrityOf(readFileSync(env.RELEASE_ARCHIVE)),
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
  const log = stripVTControlCharacters(stdout + '\n' + stderr);

  if (status > 0 && /\bERR_PNPM_PUBLISH_AVAILABILITY_TIMEOUT\b/u.test(log))
    console.warn('::warning::Upload accepted. Availability pending.');
  else if (status !== 0) {
    // Interrupted processes and post-upload availability checks cannot prove
    // that the registry refused the write, even when their logs mention a PUT.
    if (status > 0 && rejected(log, candidate)) {
      output('rejected', true);
      throw new Error('npm rejected the upload. Check Trusted Publishing.');
    }
    console.warn(
      '::warning::Upload outcome unknown. Verifying without a second upload.',
    );
  }
}
