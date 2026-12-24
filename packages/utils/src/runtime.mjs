import { EngineError } from './paths.mjs';
import { checkRoot, assertProjectTarget, createDisk } from './io.mjs';
import { applyEffects } from './effects.mjs';
import { planIndex } from './sync.mjs';
import { validateInputs } from './validate.mjs';

export function prepareProject(repoRoot, io = createDisk()) {
  const root = checkRoot(io, repoRoot);
  assertProjectTarget(io, root);
  return { root, io };
}

export function operationResult(command) {
  return { schemaVersion: 1, command, ok: true, changes: [], diagnostics: [] };
}

export function operationFailure(result, error) {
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

export function validate({ repoRoot }, dependencies = {}) {
  const result = operationResult('validate');
  try {
    const { root, io } = prepareProject(repoRoot, dependencies.io);
    validateInputs(root, io);
    return { exitCode: 0, result };
  } catch (error) {
    return operationFailure(result, error);
  }
}

export function sync(options, dependencies = {}) {
  const result = operationResult('sync');
  try {
    const { root, io } = prepareProject(options.repoRoot, dependencies.io);
    const { status, effects } = planIndex(io, root, validateInputs(root, io));
    if (status === 'protected')
      throw new EngineError(
        'DOCUMENT_CONFLICT',
        'Root AGENTS.md is not owned by @devel-solid/conventions. Preserve its content outside the generated index before synchronization.',
        2,
        'AGENTS.md',
      );
    const { exitCode, ...applied } = applyEffects(io, root, effects, options);
    return { exitCode, result: { ...result, ...applied } };
  } catch (error) {
    return operationFailure(result, error);
  }
}
