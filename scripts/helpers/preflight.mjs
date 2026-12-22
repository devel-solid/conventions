import { requireCheckout } from './publisher.mjs';
import assert from 'node:assert/strict';
import { checkHooks } from './checkout.mjs';
import { setTimeout as sleep } from 'node:timers/promises';

export function deliveryAccess(io) {
  const info = access(io);
  const { required } = io;
  checkHooks(io.root, io.git);
  const rules = io.github('rules/branches/main');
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
    const policy = io.github('rulesets/' + id);
    assert.ok(
      policy.enforcement === 'active' && policy.bypass_actors?.length === 0,
      'Inactive or bypassable main rules',
    );
  }
  return info;
}

export async function discover(io, identity, read) {
  const now = io.now ?? Date.now;
  const wait = io.wait ?? sleep;
  const deadline = now() + 120000;
  let state = 'not registered';
  for (let delay = 2000; now() < deadline; delay = Math.min(15000, delay * 2)) {
    try {
      const match = read(deadline - now());
      if (match) return match;
      state = 'not registered';
    } catch (error) {
      if (!error.retryable)
        throw new Error(
          identity +
            ' discovery stopped. Recheck before resuming. ' +
            (error instanceof SyntaxError ? 'Invalid evidence' : error.message),
        );
      state = 'transient read failure';
    }
    const remaining = deadline - now();
    if (remaining > 0) await wait(Math.min(delay, remaining));
  }
  throw new Error(
    identity + ' ' + state + '. Resume discovery for this revision.',
  );
}

export function access(io) {
  const { repo } = io;
  requireCheckout(io);
  io.gh(['auth', 'status', '--active', '--hostname', 'github.com']);
  const info = io.ghJson([
    'repo',
    'view',
    '--json',
    'nameWithOwner,isArchived,viewerPermission,defaultBranchRef',
  ]);
  assert.ok(
    info.nameWithOwner === repo &&
      info.isArchived === false &&
      ['WRITE', 'MAINTAIN', 'ADMIN'].includes(info.viewerPermission),
    'Expected write access to active ' + repo,
  );
  return info;
}

export function pullRequest(args, io, withVersion = true) {
  const [number, base, head, target] = args;
  assert.ok(
    args.length === (withVersion ? 4 : 3) &&
      /^[1-9]\d*$/u.test(number) &&
      io.sha.test(base) &&
      io.sha.test(head),
    'Expected PR BASE HEAD' + (withVersion ? ' VERSION' : ''),
  );
  return { number, base, head, target };
}

export function openRequest(io, { number, base, head }, options) {
  const pr = io.ghJson(
    [
      'pr',
      'view',
      number,
      '--json',
      io.prFields + ',isDraft,mergeStateStatus,statusCheckRollup',
    ],
    options,
  );
  assert.ok(
    pr.number === Number(number) &&
      pr.state === 'OPEN' &&
      pr.isCrossRepository === false &&
      pr.baseRefName === 'main' &&
      pr.baseRefOid === base &&
      pr.headRefOid === head,
    'PR closed or revisions changed. Reassess scope.',
  );
  return {
    pr,
    checks: pr.statusCheckRollup.filter((c) => c.name === io.required),
  };
}
