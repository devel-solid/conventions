import { EngineError } from './paths.mjs';
import { checkRoot, assertProjectTarget, disk } from './io.mjs';
import { applyEffects } from './effects.mjs';
import { projectOperation } from '../commands/doctor.mjs';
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
    if (!['install', 'doctor', 'validate', 'sync'].includes(command))
      throw new EngineError(
        'USAGE',
        'Expected install, doctor, or a private validate/sync mode.',
      );
    const io = dependencies.io ?? disk,
      root = checkRoot(io, options.repoRoot);
    assertProjectTarget(io, root);
    if (command === 'validate') {
      validateInputs(root, io);
      return { exitCode: 0, result };
    }
    if (command !== 'sync')
      return projectOperation(
        io,
        root,
        command,
        options,
        result,
        dependencies.resources,
      );
    const effects = sync(io, root);
    const { exitCode, ...applied } = applyEffects(io, root, effects, options);
    return { exitCode, result: { ...result, ...applied } };
  } catch (error) {
    result.ok = false;
    result.diagnostics.push({
      severity: 'error',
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
