import { parseArgs } from 'node:util';
import { loadRuntime } from './load-runtime.mjs';

export function checkInputs(validate, args, dependencies) {
  let repoRoot;
  try {
    const { values, tokens } = parseArgs({
      args,
      tokens: true,
      options: { 'repo-root': { type: 'string' }, json: { type: 'boolean' } },
    });
    repoRoot = values['repo-root'];
    if (
      !repoRoot?.trim() ||
      new Set(tokens.map((t) => t.name)).size !== tokens.length
    )
      throw new TypeError('Use --repo-root <directory> and --json.');
  } catch (error) {
    return {
      exitCode: 2,
      result: {
        schemaVersion: 1,
        command: 'validate',
        ok: false,
        changes: [],
        diagnostics: [{ code: 'USAGE', message: error.message }],
      },
    };
  }
  const { exitCode, result } = validate({ repoRoot }, dependencies);
  // These standalone entry points expose only code, path and message.
  result.diagnostics = result.diagnostics.map(({ code, path, message }) => ({
    code,
    path,
    message,
  }));
  return { exitCode, result };
}

export async function runValidation(url) {
  const { validate } = await loadRuntime(url);
  const { exitCode, result } = checkInputs(validate, process.argv.slice(2));
  process.exitCode = exitCode;
  process.stdout.write(JSON.stringify(result) + '\n');
}
