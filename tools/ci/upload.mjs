import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { workflow, integrityOf } from '../utils/ci.mjs';

export function run() {
  const { env, candidate, output } = workflow();
  // Keep a completed read-only step distinguishable from a skipped upload.
  if (env.UPLOAD_ALLOWED === 'false')
    console.log('Read-only recovery. Checking the existing release.');
  else {
    assert.equal(env.UPLOAD_ALLOWED, 'true', 'Missing upload decision');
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
    const log = stdout + '\n' + stderr;

    if (status > 0 && /\bERR_PNPM_PUBLISH_AVAILABILITY_TIMEOUT\b/u.test(log))
      console.warn('::warning::Upload accepted. Availability pending.');
    else if (status !== 0) {
      // Interrupted processes and post-upload availability checks cannot prove
      // that the registry refused the write, even when their logs mention a PUT.
      const writes = log
        .split(/\r?\n/u)
        .filter((line) => /\bPUT\b/iu.test(line));
      if (
        status > 0 &&
        !/\bERR_PNPM_PUBLISH_AVAILABILITY_/u.test(log) &&
        writes.length === 1 &&
        /\bPUT\s+.+?\s-\s(?:401|403)\b/iu.test(writes[0])
      ) {
        output('rejected', true);
        throw new Error('npm rejected the upload. Check Trusted Publishing.');
      }
      console.warn(
        '::warning::Upload outcome unknown. Verifying without a second upload.',
      );
    }
  }
}
