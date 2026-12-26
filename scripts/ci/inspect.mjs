import { readArgs } from '../utils/arguments.mjs';
import assert from 'node:assert/strict';
import { run, reportFailure } from '../utils/run.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { workflow } from '../utils/ci.mjs';
import { artifactName, integrityOf } from '../utils/release.mjs';

readArgs();
const { env, event, candidate: source, git, output, summary } = workflow();
assert.equal(source.version, env.RELEASE_VERSION);
const archive = join(
  env.RUNNER_TEMP,
  `devel-solid-conventions-${source.version}.tgz`,
);
try {
  const packed = JSON.parse(
    run(
      'pnpm',
      ['pack', '--ignore-scripts', '--json', '--out', archive],
      ['inherit', 'pipe', 'inherit'],
    ),
  );
  const { ok, candidate } = JSON.parse(
    run(
      'pnpm',
      ['--silent', 'dev:inspect', archive],
      ['inherit', 'pipe', 'inherit'],
    ),
  );
  assert.equal(ok, true);
  assert.equal(candidate.name, source.name);
  assert.equal(candidate.version, source.version);
  const bytes = readFileSync(archive);
  assert.equal(candidate.integrity, integrityOf(bytes));
  assert.equal(resolve(packed.filename), resolve(archive));
  for (const key of ['name', 'version', 'integrity'])
    assert.equal(packed[key], candidate[key], `Pack mismatch: ${key}`);
  const name = artifactName({
    attempt: Number(env.GITHUB_RUN_ATTEMPT),
    ...candidate,
    base: event.pull_request.base.sha,
    tree: git(['rev-parse', 'HEAD^{tree}']),
  });
  const file = join(env.RUNNER_TEMP, name);
  renameSync(archive, file);
  output('archive', file);
  output('digest', createHash('sha256').update(bytes).digest('hex'));

  summary(
    `Inspected ${candidate.name}@${candidate.version} at ${env.GITHUB_SHA} with ${candidate.integrity}`,
  );
} catch (error) {
  reportFailure(error);
}
