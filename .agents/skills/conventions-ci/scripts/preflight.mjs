import { checkHooks } from '../../../../scripts/checkout-hooks.mjs';
import assert from 'node:assert/strict';
import { access, cli, repo, sha } from './tools.mjs';
import { checkVersion } from './check-version.mjs';

import { required, runFields, watchChecks } from './discovery.mjs';
export const prFields =
  'number,baseRefName,headRefName,headRefOid,baseRefOid,state,isCrossRepository,mergeCommit,url';

function protections(io) {
  const rules = JSON.parse(
    io.gh(['api', 'repos/' + repo + '/rules/branches/main']),
  );
  const guard = rules.find(
    (r) =>
      r.type === 'required_status_checks' &&
      r.parameters.strict_required_status_checks_policy === true &&
      r.parameters.required_status_checks.some(
        (c) => c.context === required && c.integration_id === 15368,
      ),
  );
  assert.ok(guard, 'Missing strict GitHub Actions validation');
  const ids = new Set([guard.ruleset_id]);
  for (const type of ['pull_request', 'deletion', 'non_fast_forward']) {
    const rule = rules.find((r) => r.type === type);
    assert.ok(rule, 'Missing main rule ' + type);
    ids.add(rule.ruleset_id);
  }
  for (const id of ids) {
    assert.ok(Number.isSafeInteger(id), 'Unknown ruleset');
    const policy = JSON.parse(
      io.gh(['api', 'repos/' + repo + '/rulesets/' + id]),
    );
    assert.ok(
      policy.enforcement === 'active' && policy.bypass_actors?.length === 0,
      'Inactive or bypassable main rules',
    );
  }
}

export function preflight(args, io) {
  const [phase, number, base, head, target] = args;
  const merging = phase === 'merge';
  assert.ok(
    merging
      ? [4, 5].includes(args.length) &&
          /^[1-9]\d*$/u.test(number) &&
          sha.test(base) &&
          sha.test(head)
      : ['start', 'local'].includes(phase) && args.length === 1,
    'Expected start, local or merge PR BASE HEAD [VERSION]',
  );
  const info = access(io);
  if (phase !== 'local') {
    checkHooks(io.root, io.git, io.fs);
    protections(io);
  }
  const branch = io.git(['branch', '--show-current']);
  const main = io
    .git(['ls-remote', '--exit-code', 'origin', 'refs/heads/main'])
    .split('\t')[0];
  assert.match(main, sha, 'Missing main SHA');
  if (!merging) {
    const filter = branch && branch !== 'main' ? ['--head', branch] : [];
    const pulls = JSON.parse(
      io.gh([
        'pr',
        'list',
        '--state',
        'all',
        '--base',
        'main',
        ...filter,
        '--limit',
        '5',
        '--json',
        prFields,
      ]),
    );
    const runs = JSON.parse(
      io.gh([
        'run',
        'list',
        '--branch',
        branch || 'main',
        '--limit',
        '3',
        '--json',
        runFields,
      ]),
    );
    return {
      repo,
      permission: info.viewerPermission,
      main,
      branch,
      pulls,
      runs,
    };
  }
  const pr = JSON.parse(
    io.gh([
      'pr',
      'view',
      number,
      '--json',
      prFields + ',isDraft,mergeStateStatus,statusCheckRollup',
    ]),
  );
  assert.ok(
    pr.number === Number(number) &&
      pr.state === 'OPEN' &&
      !pr.isDraft &&
      pr.isCrossRepository === false &&
      pr.baseRefName === 'main' &&
      pr.headRefName === branch &&
      pr.headRefOid === head &&
      pr.baseRefOid === base &&
      main === base &&
      io.git(['rev-parse', 'HEAD']) === head,
    'PR or revisions changed. Reassess scope.',
  );
  const version = checkVersion(
    target === undefined ? [base, head] : [base, head, target],
    io.git,
  );
  const checks = pr.statusCheckRollup.filter((c) => c.name === required);
  assert.ok(
    checks.length === 1 &&
      checks[0].conclusion === 'SUCCESS' &&
      pr.mergeStateStatus === 'CLEAN',
    'Wait for current required checks and merge eligibility',
  );
  const runs = JSON.parse(
    io.gh([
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
    ]),
  );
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
}
cli(import.meta.url, async (args, io) => {
  if (args[0] !== 'watch') return preflight(args, io);
  const [, number, base, head] = args;
  assert.ok(
    args.length === 4 &&
      /^[1-9]\d*$/u.test(number) &&
      sha.test(base) &&
      sha.test(head),
    'Expected watch PR BASE HEAD',
  );
  access(io);
  await watchChecks(io, number, base, head);
  return { number, base, head, requiredChecksPassed: true };
});
