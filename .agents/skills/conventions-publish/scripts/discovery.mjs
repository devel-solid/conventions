import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { repo } from './tools.mjs';

export const required = 'Conventions PR validation';
export const runFields = 'databaseId,attempt,headSha,conclusion,status,url';

async function discover(io, identity, read) {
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

export function discoverCheck(io, number, base, head) {
  return discover(io, 'PR #' + number + ' at ' + head, (timeout) => {
    const pr = JSON.parse(
      io.gh(
        [
          'pr',
          'view',
          number,
          '--json',
          'number,state,isCrossRepository,baseRefName,baseRefOid,headRefOid,statusCheckRollup',
        ],
        { timeout },
      ),
    );
    assert.ok(
      pr.state === 'OPEN' &&
        pr.number === Number(number) &&
        pr.isCrossRepository === false &&
        pr.baseRefName === 'main' &&
        pr.baseRefOid === base &&
        pr.headRefOid === head,
      'PR closed or revisions changed',
    );
    const checks = pr.statusCheckRollup.filter((c) => c.name === required);
    assert.ok(checks.length <= 1, 'Ambiguous required check');
    if (checks.length)
      assert.ok(
        checks[0].detailsUrl?.startsWith(
          'https://github.com/' + repo + '/actions/runs/',
        ),
        'Unexpected check source',
      );
    return checks[0];
  });
}

export function discoverPush(io, merge) {
  return discover(io, 'Main push ' + merge, (timeout) => {
    const runs = JSON.parse(
      io.gh(
        [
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
          runFields + ',event,headBranch',
        ],
        { timeout },
      ),
    );
    const matches = runs.filter(
      (r) =>
        r.headSha === merge && r.event === 'push' && r.headBranch === 'main',
    );
    assert.ok(matches.length <= 1, 'Ambiguous publication runs');
    const run = matches[0];
    if (run)
      assert.ok(
        Number.isSafeInteger(run.databaseId) &&
          run.databaseId > 0 &&
          Number.isSafeInteger(run.attempt) &&
          run.attempt > 0,
        'Invalid publication run',
      );
    return run;
  });
}

export async function watchChecks(io, number, base, head) {
  await discoverCheck(io, number, base, head);
  try {
    io.gh(['pr', 'checks', number, '--required', '--watch']);
  } catch {
    throw new Error(
      'PR #' +
        number +
        ' at ' +
        head +
        ' failed or monitoring stopped. Recheck PR state before resuming.',
    );
  }
}

export async function followPush(io, merge) {
  const expected = await discoverPush(io, merge);
  const id = String(expected.databaseId);
  const context =
    'Push run ' + id + ' attempt ' + expected.attempt + ' for ' + merge;
  let active = expected.status !== 'completed';
  for (let i = 0; i < 2; i++) {
    if (active) {
      try {
        io.gh(['run', 'watch', id, '--exit-status', '--compact']);
      } catch {
        /* A disconnected watch and a failed run both require a fresh status. */
      }
    }
    let run;
    try {
      run = JSON.parse(
        io.gh([
          'run',
          'view',
          id,
          '--json',
          runFields + ',jobs,event,headBranch',
        ]),
      );
    } catch {
      throw new Error(context + ' status unknown. Resume observation.');
    }
    assert.ok(
      run.databaseId === expected.databaseId &&
        run.attempt === expected.attempt &&
        run.headSha === merge &&
        run.event === 'push' &&
        run.headBranch === 'main',
      context + ' changed. Reconcile attempts.',
    );
    if (run.status === 'completed') {
      assert.equal(
        run.conclusion,
        'success',
        context +
          ' ended with ' +
          run.conclusion +
          '. Inspect before retrying.',
      );
      return run;
    }
    active = true;
  }
  throw new Error(context + ' still pending. Resume observation.');
}
