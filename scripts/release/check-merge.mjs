import { readArgs } from '../utils/arguments.mjs';
import assert from 'node:assert/strict';
import { report, revisions } from '../utils/publisher.mjs';
import {
  deliveryAccess,
  access,
  discover,
  assertPullRequest,
  openRequest,
  prArtifact,
} from '../utils/preflight.mjs';
import { checkVersion, PACKAGE_NAME } from '../utils/release.mjs';
import { releaseState, requireAvailable } from '../utils/publication.mjs';

async function checkMerge(io, request) {
  assertPullRequest(io, request);
  const { number, base, head, target } = request;
  const { repo, git } = io;
  const identity = `PR #${number} at ${head}`;
  access(io);
  await discover(io, identity, (timeout) => {
    const { checks } = openRequest(io, request, { timeout });
    assert.ok(checks.length <= 1, 'Ambiguous required check');
    if (checks.length)
      assert.ok(
        checks[0].detailsUrl?.startsWith(
          `https://github.com/${io.repo}/actions/runs/`,
        ),
        'Unexpected check source',
      );
    return checks[0];
  });
  try {
    io.gh(['pr', 'checks', number, '--required', '--watch']);
  } catch {
    throw new Error(
      `${identity} failed or monitoring stopped. Recheck PR state before resuming.`,
    );
  }

  const state = await releaseState(io, base, PACKAGE_NAME);
  requireAvailable(state.main, state.data, state.tags, target);
  deliveryAccess(io);
  const { branch, main } = revisions(io);
  const { pr, checks } = openRequest(io, request);
  assert.ok(
    !pr.isDraft &&
      pr.headRefName === branch &&
      main === base &&
      io.git(['rev-parse', 'HEAD']) === head,
    'PR or revisions changed. Reassess scope.',
  );
  const version = checkVersion(request, io.git);
  assert.ok(
    checks.length === 1 &&
      checks[0].conclusion === 'SUCCESS' &&
      pr.mergeStateStatus === 'CLEAN',
    'Wait for current required checks and merge eligibility',
  );
  // An up-to-date PR has the same tree as the tested merge.
  git(['merge-base', '--is-ancestor', base, head]);
  const { runId, attempt, artifactId } = prArtifact(io.github, {
    repository: repo,
    number: pr.number,
    base,
    head,
    version: target,
    tree: git(['rev-parse', head + '^{tree}']),
    check: checks[0].detailsUrl,
  });
  const run = {
    databaseId: runId,
    attempt,
    headSha: head,
    conclusion: 'success',
    status: 'completed',
    url: `https://github.com/${repo}/actions/runs/${runId}`,
  };
  return { number, branch, version, run, artifactId };
}

const {
  positionals: [number, base, head, target],
} = readArgs(4);
await report(checkMerge, { number, base, head, target });
