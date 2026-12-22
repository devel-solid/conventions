import assert from 'node:assert/strict';
import { report, revisions } from '../../helpers/publisher.mjs';
import {
  deliveryAccess,
  pullRequest,
  openRequest,
} from '../../helpers/preflight.mjs';
import { checkVersion } from '../../helpers/release.mjs';
await report((args, io) => {
  const request = pullRequest(args, io);
  const { number, base, head, target } = request;
  const { repo, runFields } = io;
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
  const runs = io.ghJson([
    'run',
    'list',
    '--workflow',
    'node.yml',
    '--event',
    'pull_request',
    '--commit',
    head,
    '--json',
    runFields,
  ]);
  const run = runs.find(
    (r) =>
      Number.isSafeInteger(r.databaseId) &&
      Number.isSafeInteger(r.attempt) &&
      r.attempt > 0 &&
      r.headSha === head &&
      r.conclusion === 'success' &&
      checks[0].detailsUrl?.startsWith(
        'https://github.com/' + repo + '/actions/runs/' + r.databaseId + '/',
      ),
  );
  assert.ok(run, 'Missing matching validation run');
  return { number, branch, version, run };
});
