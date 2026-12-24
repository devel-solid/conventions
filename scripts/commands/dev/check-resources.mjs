import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  packageAssets,
  prepareResources,
} from '../../helpers/package-assets.mjs';
import { execute } from '../../../src/cli/helpers/runtime.mjs';
import { validate } from '../../helpers/candidate.mjs';

const root = process.cwd();
function report({ exitCode, result }) {
  console.log(JSON.stringify(result));
  // Check the index against current inputs separately from any proposed defaults.
  const sync = result.command === 'sync';
  if (result.changes.some((change) => sync || change.path !== 'AGENTS.md')) {
    const drift = sync ? 'Generated index differs' : 'Managed resources differ';
    console.error(drift + '. Run pnpm run dev:dogfood and review the diff.');
    exitCode ||= 1;
  }
  if (result.health?.exitCode) {
    console.error(
      'Project health findings remain. Review the reported diagnostics.',
    );
    exitCode = Math.max(exitCode, result.health.exitCode);
  }
  if (exitCode) process.exitCode = Math.max(process.exitCode ?? 0, exitCode);
}

const temporary = fs.mkdtempSync(
  join(fs.realpathSync(tmpdir()), 'conventions-resources-'),
);
try {
  const resources = await packageAssets(
    root,
    prepareResources(root),
    temporary,
  );
  report(
    await execute('install', { repoRoot: root, dryRun: true }, { resources }),
  );
  report(await execute('sync', { repoRoot: root, check: true }));
  console.log(JSON.stringify(validate(root)));
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
