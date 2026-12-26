import assert from 'node:assert/strict';
import { appendFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { versionAt, livePackage } from './release.mjs';
import { git } from './checkout.mjs';

export function workflow() {
  const env = process.env;
  const { name, version } = livePackage();
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
  const commit = env.GITHUB_SHA;
  assert.equal(git(['rev-parse', 'HEAD']), commit);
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
