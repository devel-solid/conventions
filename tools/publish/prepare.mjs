import { report, requireCheckout } from '../utils/publisher.mjs';
import { checkVersion } from '../utils/release.mjs';

function prepare(io, { base, target }) {
  const candidate = requireCheckout(io);
  const version = checkVersion(
    { base, head: 'worktree', target },
    io.git,
    candidate,
  );
  io.pnpm(['tools', 'repository', 'dogfood']);
  io.pnpm(['tools', 'repository', 'check']);
  return { version };
}

export function run(base, target) {
  return report(prepare, { base, target });
}
