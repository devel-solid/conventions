import { EngineError } from './paths.mjs';
import { checkRoot, assertProjectTarget, disk } from './io.mjs';
import { applyEffects } from './effects.mjs';
import { install } from '../commands/install.mjs';
import { sync } from '../commands/sync.mjs';
import { validateInputs } from '../commands/validate.mjs';
export async function execute(command, options, dependencies = {}) {
  const result = {
    schemaVersion: 1,
    command,
    ok: true,
    changes: [],
    diagnostics: [],
  };
  try {
    if (!['install', 'validate', 'sync'].includes(command))
      throw new EngineError(
        'USAGE',
        'Expected install, or a private validate/sync mode.',
      );
    const io = dependencies.io ?? disk,
      root = checkRoot(io, options.repoRoot);
    assertProjectTarget(io, root);
    if (command === 'validate') {
      validateInputs(root, io);
      return { exitCode: 0, result };
    }
    const effects =
      command === 'install'
        ? install(io, root, dependencies.resources)
        : sync(io, root);
    if (options.dryRun || options.check) {
      result.changes = effects.map(({ path, action }) => ({
        path,
        action,
        status: 'pending',
      }));
      const exitCode = options.check && effects.length ? 1 : 0;
      result.ok = exitCode === 0;
      return { exitCode, result };
    }
    const { exitCode, ...applied } = applyEffects(io, root, effects);
    return { exitCode, result: { ...result, ...applied } };
  } catch (error) {
    result.ok = false;
    result.diagnostics.push({
      code: error instanceof EngineError ? error.code : 'IO_FAILURE',
      message: error instanceof Error ? error.message : 'Operation failed.',
      ...(error?.path ? { path: error.path } : {}),
    });
    return {
      exitCode: error instanceof EngineError ? error.exitCode : 3,
      result,
    };
  }
}
