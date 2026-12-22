import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packageAssets, prepareSkills } from '../../helpers/package-assets.mjs';
import { execute } from '../../../src/helpers/runtime.mjs';
import { validate } from '../../helpers/candidate.mjs';

const root = process.cwd();
function report({ exitCode, result }, drift) {
  console.log(JSON.stringify(result));
  if (result.changes.length) {
    console.error(drift + '. Run pnpm run dev:dogfood and review the diff.');
    exitCode ||= 1;
  }
  if (exitCode) process.exitCode = Math.max(process.exitCode ?? 0, exitCode);
}

const temporary = fs.mkdtempSync(
  join(fs.realpathSync(tmpdir()), 'conventions-resources-'),
);
try {
  const resources = await packageAssets(root, prepareSkills(root), temporary);
  report(
    await execute('install', { repoRoot: root, dryRun: true }, { resources }),
    'Managed resources differ',
  );
  report(
    await execute('sync', { repoRoot: root, check: true }),
    'Generated index differs',
  );
  console.log(JSON.stringify(validate(root)));
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
