import assert from 'node:assert/strict';
import { report, requireCheckout } from '../../helpers/publisher.mjs';
import { checkVersion } from '../../helpers/release.mjs';

await report((args, io) => {
  assert.equal(args.length, 2, 'Expected BASE VERSION');
  const [base, target] = args;
  requireCheckout(io);
  const version = checkVersion([base, 'worktree', target], io.git);
  io.pnpm(['run', 'dev:dogfood']);
  io.pnpm(['run', 'dev:check']);
  return { version };
});
