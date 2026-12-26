import { readArgs } from '../utils/arguments.mjs';
import { report, requireCheckout } from '../utils/publisher.mjs';
import { checkVersion } from '../utils/release.mjs';

function prepare(io, { base, target }) {
  const candidate = requireCheckout(io);
  const version = checkVersion(
    { base, head: 'worktree', target },
    io.git,
    candidate,
  );
  io.pnpm(['dev:dogfood'], { progress: true });
  io.pnpm(['dev:check'], { progress: true });
  return { version };
}

const {
  positionals: [base, target],
} = readArgs(2);
await report(prepare, { base, target });
