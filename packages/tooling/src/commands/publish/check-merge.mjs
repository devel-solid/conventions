import assert from 'node:assert/strict';
import { report, revisions } from '../../utils/publisher.mjs';
import {
  deliveryAccess,
  pullRequest,
  openRequest,
  prArtifact,
} from '../../utils/preflight.mjs';
import { checkVersion } from '../../utils/release.mjs';

function checkMerge(args, io) {
  const request = pullRequest(args, io);
  const { number, base, head, target } = request;
  const { repo, git } = io;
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
  const version = checkVersion([base, head, target], io.git);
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

export function run(args) {
  return report(args, checkMerge);
}
