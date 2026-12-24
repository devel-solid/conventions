import { parseArgs } from 'node:util';
import { loadRuntime } from './load-runtime.mjs';

export function executeOperation(command, operation, args, dependencies) {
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
        command,
        ok: false,
        changes: [],
        diagnostics: [{ code: 'USAGE', message: error.message }],
      },
    };
  }
  const { exitCode, result } = operation({ repoRoot }, dependencies);
  // Preserve the input checker’s diagnostic shape and the full sync result.
  if (command === 'validate')
    result.diagnostics = result.diagnostics.map(({ code, path, message }) => ({
      code,
      path,
      message,
    }));
  return { exitCode, result };
}

export async function runProjectOperation(url, command) {
  const runtime = await loadRuntime(url, { command });
  const { exitCode, result } = executeOperation(
    command,
    runtime[command],
    process.argv.slice(2),
  );
  process.exitCode = exitCode;
  process.stdout.write(JSON.stringify(result) + '\n');
}
