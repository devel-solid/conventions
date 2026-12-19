import assert from 'node:assert/strict';
import { access, cli, repo, sha } from './tools.mjs';
import { checkVersion } from './check-version.mjs';
import { prFields, runFields } from './preflight.mjs';

function job(run, name, result) {
  const matches = run.jobs.filter((j) => j.name === name);
  assert.ok(
    matches.length === 1 && matches[0].conclusion === result,
    'Expected ' + name + ' ' + result,
  );
  return matches[0];
}

function verifyRelease(io, run, publish, merge, version, integrity) {
  assert.match(
    integrity,
    /^sha512-[A-Za-z0-9+/]{86}==$/u,
    'Missing verified archive integrity',
  );
  for (const name of [
    'Download the approved PR tarball',
    'Verify downloaded bytes, reconcile npm and bind the tag',
    'Verify registry metadata, downloaded bytes and remote tag',
  ]) {
    assert.ok(
      publish.steps.some(
        (step) => step.name === name && step.conclusion === 'success',
      ),
      'Missing release step ' + name,
    );
  }
  const log = io.gh([
    'run',
    'view',
    String(run.databaseId),
    '--attempt',
    String(run.attempt),
    '--log',
  ]);
  const artifact = log
    .split(/\r?\n/u)
    .find(
      (line) =>
        line.includes('Verified PR artifact ') &&
        line.endsWith(
          'for @devel-solid/conventions@' +
            version +
            ' at ' +
            merge +
            ' with ' +
            integrity,
        ),
    );
  assert.ok(
    artifact &&
      log.includes(
        'Registry identity and downloaded archive integrity verified for @devel-solid/conventions@' +
          version +
          '.',
      ),
    'Missing verified artifact or npm evidence',
  );
  const tag = 'conventions-v' + version;
  const ref = JSON.parse(
    io.gh(['api', 'repos/' + repo + '/git/ref/tags/' + tag]),
  );
  assert.ok(
    ref.object.type === 'tag' && sha.test(ref.object.sha),
    'Expected annotated tag',
  );
  const annotation = JSON.parse(
    io.gh(['api', 'repos/' + repo + '/git/tags/' + ref.object.sha]),
  );
  assert.ok(
    annotation.tag === tag &&
      annotation.object.type === 'commit' &&
      annotation.object.sha === merge,
    'Tag targets another revision',
  );
  assert.deepEqual(
    annotation.message.split('\n').filter((l) => l.startsWith('Integrity:')),
    ['Integrity: ' + integrity],
    'Tag integrity mismatch',
  );
}

export function outcome(args, io) {
  const [number, base, head, target, integrity] = args;
  assert.ok(
    [3, 5].includes(args.length) &&
      /^[1-9]\d*$/u.test(number) &&
      sha.test(base) &&
      sha.test(head),
    'Expected PR BASE HEAD [VERSION INTEGRITY]',
  );
  const info = access(io);
  const pr = JSON.parse(io.gh(['pr', 'view', number, '--json', prFields]));
  const merge = pr.mergeCommit?.oid;
  assert.ok(
    pr.number === Number(number) &&
      pr.state === 'MERGED' &&
      pr.isCrossRepository === false &&
      pr.baseRefName === 'main' &&
      pr.headRefOid === head &&
      sha.test(merge),
    'Expected matching merged PR',
  );
  io.git(['merge-base', '--is-ancestor', merge, 'refs/remotes/origin/main']);
  assert.equal(
    io.git(['rev-parse', merge + '^1']),
    base,
    'Unexpected pre-merge main',
  );
  const version = checkVersion(
    args.length === 5 ? [base, merge, target] : [base, merge],
    io.git,
  );
  const runs = JSON.parse(
    io.gh([
      'run',
      'list',
      '--workflow',
      'publish.yml',
      '--event',
      'push',
      '--branch',
      'main',
      '--commit',
      merge,
      '--json',
      runFields,
    ]),
  );
  assert.ok(
    runs.length === 1 &&
      runs[0].headSha === merge &&
      Number.isSafeInteger(runs[0].databaseId),
    'Missing or ambiguous push run',
  );
  const run = JSON.parse(
    io.gh([
      'run',
      'view',
      String(runs[0].databaseId),
      '--json',
      runFields + ',jobs,event,headBranch',
    ]),
  );
  assert.ok(
    run.databaseId === runs[0].databaseId &&
      Number.isSafeInteger(run.attempt) &&
      run.attempt > 0 &&
      run.attempt === runs[0].attempt &&
      run.headSha === merge &&
      run.event === 'push' &&
      run.headBranch === 'main' &&
      run.status === 'completed' &&
      run.conclusion === 'success',
    'Push run ' + runs[0].databaseId + ' pending, changed or unsuccessful',
  );
  job(run, 'plan', 'success');
  const publish = job(run, 'Publish to npm', target ? 'success' : 'skipped');
  if (target) verifyRelease(io, run, publish, merge, target, integrity);
  return {
    pr: pr.number,
    branch: pr.headRefName,
    defaultBranch: info.defaultBranchRef?.name,
    head,
    base,
    merge,
    version: version.after,
    run: run.databaseId,
    attempt: run.attempt,
    url: run.url,
    npm: publish.conclusion,
  };
}
cli(import.meta.url, outcome);
