import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { workflow, artifactName, integrityOf } from '../../utils/ci.mjs';
import { getCliFilter } from '../../utils/release.mjs';

export function run() {
  const { env, event, candidate: source, git, output, summary } = workflow();
  assert.equal(source.version, env.RELEASE_VERSION);
  const archive = join(
    env.RUNNER_TEMP,
    `devel-solid-conventions-${source.version}.tgz`,
  );
  const packed = JSON.parse(
    execFileSync(
      'pnpm',
      [
        ...getCliFilter(),
        'pack',
        '--ignore-scripts',
        '--json',
        '--out',
        archive,
      ],
      { encoding: 'utf8' },
    ),
  );
  const { ok, candidate } = JSON.parse(
    execFileSync(
      'pnpm',
      ['--silent', ...getCliFilter(), 'run', 'inspect', archive],
      { encoding: 'utf8' },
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
}
