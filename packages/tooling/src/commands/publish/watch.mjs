import assert from 'node:assert/strict';
import { report } from '../../utils/publisher.mjs';
import {
  access,
  discover,
  pullRequest,
  openRequest,
} from '../../utils/preflight.mjs';

async function watch(args, io) {
  const request = pullRequest(args, io, false);
  const { number, base, head } = request;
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
  return { number, base, head, requiredChecksPassed: true };
}

export function run(args) {
  return report(args, watch);
}
