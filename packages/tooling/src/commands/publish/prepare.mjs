import assert from 'node:assert/strict';
import { report, requireCheckout } from '../../utils/publisher.mjs';
import { checkVersion, getCliFilter } from '../../utils/release.mjs';

function prepare(args, io) {
  assert.equal(args.length, 2, 'Expected BASE VERSION');
  const [base, target] = args;
  const candidate = requireCheckout(io);
  const version = checkVersion([base, 'worktree', target], io.git, candidate);
  io.pnpm([...getCliFilter(), 'run', 'dogfood']);
  io.pnpm(['run', 'check']);
  return { version };
}

export function run(args) {
  return report(args, prepare);
}
