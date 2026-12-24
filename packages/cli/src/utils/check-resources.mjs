import { sync } from '@devel-solid/conventions-utils';
import { install } from '../commands/install.mjs';

export function checkResources(repoRoot, resources, output = console, io) {
  if (!repoRoot) throw new Error('Run from the workspace root.');
  let status = 0;
  function report({ exitCode, result }) {
    output.log(JSON.stringify(result));
    // Check the index against current inputs separately from any proposed defaults.
    const indexCheck = result.command === 'sync';
    if (
      result.changes.some((change) => indexCheck || change.path !== 'AGENTS.md')
    ) {
      const drift = indexCheck
        ? 'Generated index differs'
        : 'Managed resources differ';
      output.error(
        drift +
          '. Run pnpm --filter @devel-solid/conventions --fail-if-no-match run dogfood and review the diff.',
      );
      exitCode ||= 1;
    }
    if (result.health?.exitCode) {
      output.error(
        'Project health findings remain. Review the reported diagnostics.',
      );
      exitCode = Math.max(exitCode, result.health.exitCode);
    }
    if (exitCode) status = Math.max(status, exitCode);
  }

  report(install({ repoRoot, dryRun: true }, { resources, io }));
  report(sync({ repoRoot, check: true }, { io }));
  return status;
}
