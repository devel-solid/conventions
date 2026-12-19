import assert from 'node:assert/strict';
import { access, cli, repo, sha } from './tools.mjs';
import { checkVersion } from './check-version.mjs';
import { followPush } from './discovery.mjs';
import { prFields } from './preflight.mjs';

function requireConclusion(items, name, result = 'success') {
  const matches = items.filter((j) => j.name === name);
  assert.ok(
    matches.length === 1 && matches[0].conclusion === result,
    'Expected ' + name + ' ' + result,
  );
  return matches[0];
}

function logLines(io, id, attempt) {
  return io
    .gh(['run', 'view', String(id), '--attempt', String(attempt), '--log'])
    .split(/\r?\n/u);
}

// gh prefixes each log message with the job, step and timestamp.
function evidence(lines, job, step, prefix) {
  const start = job + '\t' + step + '\t';
  const matches = lines
    .filter((line) => line.startsWith(start))
    .map((line) => line.slice(start.length).replace(/^\S+ /u, ''))
    .filter((line) => line.startsWith(prefix));
  assert.equal(matches.length, 1, 'Expected unique evidence from ' + step);
  return matches[0];
}

function verifyRelease(io, run, publish, pr, merge, version) {
  const prepare = 'Verify downloaded bytes, reconcile npm and bind the tag';
  const verify = 'Verify registry metadata, downloaded bytes and remote tag';
  for (const name of ['Download the approved PR tarball', prepare, verify]) {
    requireConclusion(publish.steps, name);
  }
  const lines = logLines(io, run.databaseId, run.attempt);
  const plan = evidence(
    lines,
    'plan',
    'Check the version change, merged PR and validation attempt',
    'PR #',
  );
  const match =
    /^PR #([1-9]\d*), run ([1-9]\d*), attempt ([1-9]\d*), artifact ([1-9]\d*)$/u.exec(
      plan,
    );
  assert.ok(
    match && match[1] === String(pr.number),
    'Missing or mismatched release plan',
  );
  const [runId, attempt, artifactId] = match.slice(2).map(Number);
  assert.ok(
    [runId, attempt, artifactId].every(Number.isSafeInteger),
    'Invalid artifact identity',
  );
  const validation = JSON.parse(
    io.gh([
      'api',
      'repos/' + repo + '/actions/runs/' + runId + '/attempts/' + attempt,
    ]),
  );
  assert.ok(
    validation.id === runId &&
      validation.run_attempt === attempt &&
      validation.path === '.github/workflows/node.yml' &&
      validation.event === 'pull_request' &&
      validation.display_title === 'Validate PR ' + pr.number &&
      validation.head_sha === pr.headRefOid &&
      validation.status === 'completed' &&
      validation.conclusion === 'success',
    'Mismatched PR validation attempt',
  );
  const pkg = '@devel-solid/conventions@' + version;
  const inspection = evidence(
    logLines(io, runId, attempt),
    'package',
    'Pack and inspect',
    'Inspected ',
  );
  const inspected =
    /^Inspected (\S+) at ([a-f0-9]{40}) with (sha512-[A-Za-z0-9+/]{86}==)$/u.exec(
      inspection,
    );
  assert.ok(
    inspected && inspected[1] === pkg,
    'Missing or mismatched PR inspection',
  );
  const [, , testMerge, integrity] = inspected;
  assert.ok(
    evidence(lines, publish.name, prepare, 'Verified PR artifact ') ===
      'Verified PR artifact ' +
        artifactId +
        ' from run ' +
        runId +
        ' attempt ' +
        attempt +
        ' for ' +
        pkg +
        ' at ' +
        merge +
        ' with ' +
        integrity,
    'Downloaded artifact differs from PR inspection',
  );
  const registry =
    'Registry identity and downloaded archive integrity verified for ';
  assert.ok(
    evidence(lines, publish.name, verify, registry) === registry + pkg + '.',
    'Missing npm evidence',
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
  return {
    validation: { run: runId, attempt, url: validation.html_url, testMerge },
    artifactId,
    tag,
    integrity,
  };
}

export async function outcome(args, io) {
  const [number, base, head, target] = args;
  assert.ok(
    [3, 4].includes(args.length) &&
      /^[1-9]\d*$/u.test(number) &&
      sha.test(base) &&
      sha.test(head),
    'Expected PR BASE HEAD [VERSION]',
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
    args.length === 4 ? [base, merge, target] : [base, merge],
    io.git,
  );
  const run = await followPush(io, merge);
  requireConclusion(run.jobs, 'plan');
  const publish = requireConclusion(
    run.jobs,
    'Publish to npm',
    target ? 'success' : 'skipped',
  );
  const release = target
    ? verifyRelease(io, run, publish, pr, merge, target)
    : {};
  return {
    ...release,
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
