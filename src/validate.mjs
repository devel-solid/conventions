import { parseArgs } from 'node:util';
import { checkRoot, assertProjectTarget, disk } from './io.mjs';
import { loadRuntime } from './load-runtime.mjs';

export async function validate(url) {
  const { validateInputs } = await loadRuntime(url);
  const result = {
    schemaVersion: 1,
    command: 'validate',
    ok: true,
    changes: [],
    diagnostics: [],
  };
  try {
    const { values, tokens } = parseArgs({
      tokens: true,
      options: { 'repo-root': { type: 'string' }, json: { type: 'boolean' } },
    });
    if (
      !values['repo-root']?.trim() ||
      new Set(tokens.map((t) => t.name)).size !== tokens.length
    )
      throw new TypeError('Use --repo-root <directory> and --json.');
    const root = checkRoot(disk, values['repo-root']);
    assertProjectTarget(disk, root);
    validateInputs(root);
  } catch (error) {
    result.ok = false;
    const usage = error instanceof TypeError;
    process.exitCode = usage ? 2 : (error.exitCode ?? 3);
    result.diagnostics.push({
      code: usage ? 'USAGE' : (error.code ?? 'IO_FAILURE'),
      path: error.path,
      message: error.message,
    });
  }
  process.stdout.write(JSON.stringify(result) + '\n');
}
