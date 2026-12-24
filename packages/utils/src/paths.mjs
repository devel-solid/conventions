import { isAbsolute, relative, resolve } from 'node:path/posix';
export class EngineError extends Error {
  constructor(code, message, exitCode = 2, path) {
    super(message);
    this.code = code;
    this.exitCode = exitCode;
    this.path = path;
  }
}
export function portableKey(path) {
  return path.normalize('NFC').toLowerCase();
}
export function relativePath(path) {
  if (
    !path.trim() ||
    isAbsolute(path) ||
    /[\x00-\x1f]/u.test(path) ||
    path.split('/').some((part) => !part || part === '.' || part === '..')
  )
    throw new EngineError(
      'PATH_INVALID',
      `Unsafe relative path: ${path}.`,
      2,
      path,
    );
  return path;
}
export function containedPath(root, path) {
  const target = resolve(root, relativePath(path));
  const rel = relative(root, target);
  if (!rel || rel === '..' || rel.startsWith('../') || isAbsolute(rel))
    throw new EngineError(
      'PATH_ESCAPE',
      `Path escapes the project: ${path}.`,
      2,
      path,
    );
  return target;
}
export function uniquePaths(paths) {
  const seen = new Map(),
    prefixes = new Map();
  for (const path of paths) {
    const parts = relativePath(path).split('/');
    for (let index = 1; index <= parts.length; index++) {
      const display = parts.slice(0, index).join('/'),
        prefix = portableKey(display),
        prior = prefixes.get(prefix);
      if (prior && prior !== display)
        throw new EngineError(
          'PATH_COLLISION',
          `Portable directory/path alias: ${prior} and ${display}.`,
          2,
          path,
        );
      prefixes.set(prefix, display);
    }
    const key = portableKey(path);
    for (const [other, display] of seen) {
      if (
        key === other ||
        key.startsWith(`${other}/`) ||
        other.startsWith(`${key}/`)
      )
        throw new EngineError(
          'PATH_COLLISION',
          `Equivalent or overlapping paths: ${display} and ${path}.`,
          2,
          path,
        );
    }
    seen.set(key, path);
  }
}
