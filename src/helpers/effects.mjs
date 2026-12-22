import { randomUUID } from 'node:crypto';
import { join, dirname } from 'node:path/posix';
import { EngineError, relativePath, containedPath } from './paths.mjs';
import { inspect, read } from './io.mjs';
function parents(io, root, path) {
  const parts = relativePath(path).split('/');
  for (let index = 1; index < parts.length; index++) {
    const parent = parts.slice(0, index).join('/');
    if (!inspect(io, root, parent, 'directory'))
      io.mkdir(containedPath(root, parent));
  }
}
function createDirectory(io, root, path) {
  if (inspect(io, root, path, 'directory')) return;
  parents(io, root, path);
  io.mkdir(containedPath(root, path));
}
function unchanged(io, root, path, previous) {
  const exists = inspect(io, root, path, 'file');
  const current = exists ? io.read(containedPath(root, path)) : undefined;
  if (
    !!current !== !!previous ||
    (current && !Buffer.from(current).equals(previous))
  )
    throw new EngineError(
      'DESTINATION_CHANGED',
      `Destination changed after preflight: ${path}. Run the command again.`,
      3,
      path,
    );
}
function replaceFile(io, root, path, content, previous) {
  unchanged(io, root, path, previous);
  parents(io, root, path);
  const target = containedPath(root, path);
  const temporary = join(dirname(target), `.tmp-${randomUUID()}.tmp`);
  let created = false;
  try {
    io.writeExclusive(temporary, content);
    created = true;
    unchanged(io, root, path, previous);
    io.rename(temporary, target);
  } finally {
    if (created && io.info(temporary)) io.unlink(temporary);
  }
}
function removeFile(io, root, path, previous) {
  unchanged(io, root, path, previous);
  if (inspect(io, root, path, 'file')) io.unlink(containedPath(root, path));
}
const diagnostic = (error) => ({
  code: error instanceof EngineError ? error.code : 'IO_FAILURE',
  message: error instanceof Error ? error.message : 'File operation failed.',
  ...(error?.path ? { path: error.path } : {}),
});
export function applyEffects(io, root, effects, { dryRun, check }) {
  const changes = effects.map(({ path, action }) => ({
    path,
    action,
    status: 'pending',
  }));
  if (dryRun || check) {
    const exitCode = check && changes.length ? 1 : 0;
    return { exitCode, ok: !exitCode, changes, diagnostics: [] };
  }
  let completed = 0;
  try {
    for (const effect of effects) {
      if (effect.action === 'delete') {
        if (effect.directory) {
          if (inspect(io, root, effect.path, 'directory'))
            io.rmdir(containedPath(root, effect.path));
        } else removeFile(io, root, effect.path, effect.previous);
      } else if (effect.directory) {
        createDirectory(io, root, effect.path);
      } else {
        replaceFile(io, root, effect.path, effect.content, effect.previous);
      }
      changes[completed].status = 'completed';
      completed++;
      if (
        effect.path === 'AGENTS.md' &&
        !Buffer.from(read(io, root, effect.path)).equals(effect.content)
      )
        throw new EngineError(
          'INDEX_CHANGED',
          'Index changed during synchronization. Check freshness again.',
          3,
          effect.path,
        );
    }
    return { exitCode: 0, ok: true, changes, diagnostics: [] };
  } catch (error) {
    return {
      exitCode: 3,
      ok: false,
      changes,
      diagnostics: [
        diagnostic(error),
        {
          code: 'RETRY_OPERATION',
          message: `${completed} of ${effects.length} effects completed. Fix the error and repeat the same authorized operation; no rollback was performed.`,
        },
      ],
    };
  }
}

export function compare(io, root, path, content, verify) {
  const existing = inspect(io, root, path, 'file');
  const previous = existing ? io.read(containedPath(root, path)) : undefined;
  if (existing) verify?.(previous);
  if (!existing || !Buffer.from(previous).equals(content))
    return { path, action: existing ? 'update' : 'create', content, previous };
}
