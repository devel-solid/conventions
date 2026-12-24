import { report } from '../../utils/publisher.mjs';
import { checkVersion, livePackage } from '../../utils/release.mjs';

function checkTarget(args, { git, pnpm }) {
  const candidate = args[1] === 'worktree' ? livePackage(pnpm) : undefined;
  return checkVersion(args, git, candidate);
}

export function run(args) {
  return report(args, checkTarget);
}
