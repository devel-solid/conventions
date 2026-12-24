#!/usr/bin/env node
import { report } from '../../utils/publisher.mjs';
import { checkVersion, livePackage } from '../../utils/release.mjs';
await report((args, { git, pnpm }) => {
  const candidate = args[1] === 'worktree' ? livePackage(pnpm) : undefined;
  return checkVersion(args, git, candidate);
});
