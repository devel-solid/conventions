import { PACKAGE_NAME, BINARY } from './product.mjs';
import * as fs from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path/posix';

import {
  EngineError,
  containedPath,
  portableKey,
  relativePath,
} from './paths.mjs';
export const disk = {
  info(path) {
    try {
      const stat = fs.lstatSync(path);
      return {
        kind: stat.isSymbolicLink()
          ? 'link'
          : stat.isFile()
            ? 'file'
            : stat.isDirectory()
              ? 'directory'
              : 'other',
        nlink: stat.nlink,
      };
    } catch (error) {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    }
  },
  names: fs.readdirSync,
  read: fs.readFileSync,
  mkdir: fs.mkdirSync,
  writeExclusive: (path, content) => {
    const descriptor = fs.openSync(path, 'wx');
    try {
      fs.writeFileSync(descriptor, content);
    } catch (error) {
      fs.closeSync(descriptor);
      fs.unlinkSync(path);
      throw error;
    }
    fs.closeSync(descriptor);
  },
  rename: fs.renameSync,
  unlink: fs.unlinkSync,
  rmdir: fs.rmdirSync,
};
export function checkRoot(io, root) {
  const absolute = resolve(root);
  let current = absolute;
  while (true) {
    if (io.info(current)?.kind !== 'directory')
      throw new EngineError(
        'ROOT',
        'Project root and its ancestors must be existing regular directories without links.',
        2,
        current,
      );
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return absolute;
}
function packageIdentity(io, root, path) {
  if (!inspect(io, root, path, 'file')) return undefined;
  try {
    return JSON.parse(
      Buffer.from(io.read(containedPath(root, path))).toString('utf8'),
    );
  } catch {
    return undefined;
  }
}
function toolPackage(value, name, bin) {
  return (
    value?.name === name &&
    (typeof value.bin?.[bin] === 'string' ||
      (typeof value.bin === 'string' && name.split('/').at(-1) === bin))
  );
}
export function assertProjectTarget(io, root) {
  let current = root;
  while (true) {
    const parent = dirname(current);
    const installationParent = basename(parent).startsWith('@')
      ? dirname(parent)
      : parent;
    if (
      basename(installationParent).toLowerCase() === 'node_modules' &&
      toolPackage(
        packageIdentity(io, current, 'package.json'),
        PACKAGE_NAME,
        BINARY,
      )
    )
      throw new EngineError(
        'PACKAGE_TARGET',
        'Project resources cannot target an installed conventions package or its descendants.',
        2,
        current,
      );
    if (parent === current) break;
    current = parent;
  }
}
export function inspect(io, root, path, expected, bundled = false) {
  checkRoot(io, root);
  const normalized = relativePath(path);
  containedPath(root, normalized);
  let current = root;
  const parts = normalized.split('/');
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    if (io.info(current)?.kind === 'directory') {
      const alias = io
        .names(current)
        .find(
          (name) => portableKey(name) === portableKey(part) && name !== part,
        );
      if (alias)
        throw new EngineError(
          'PATH_ALIAS',
          `Portable path alias: ${path} conflicts with ${alias}.`,
          2,
          path,
        );
    }
    current = join(current, part);
    const info = io.info(current);
    if (!info) return undefined;
    const leaf = index === parts.length - 1;
    const kind = leaf ? expected : 'directory';
    if (
      info.kind === 'link' ||
      info.kind === 'other' ||
      (info.kind === 'file' && info.nlink > 1 && !(bundled && leaf))
    )
      throw new EngineError(
        'PATH_UNSAFE',
        `Unsafe link or special file: ${path}.`,
        2,
        path,
      );
    if (kind && info.kind !== kind)
      throw new EngineError(
        'PATH_TYPE',
        `Expected a ${kind}: ${path}.`,
        2,
        path,
      );
  }
  return io.info(current);
}
export function walk(io, root, directory, bundled = false) {
  if (!inspect(io, root, directory, 'directory')) return [];
  const files = [];
  for (const name of io.names(containedPath(root, directory)).sort()) {
    const path = `${directory}/${name}`;
    const info = inspect(io, root, path, undefined, bundled);
    if (info?.kind === 'directory')
      files.push(...walk(io, root, path, bundled));
    else if (info?.kind === 'file') files.push(path);
  }
  return files;
}
export function read(io, root, path) {
  if (!inspect(io, root, path, 'file'))
    throw new EngineError(
      'SOURCE_MISSING',
      `Missing source: ${path}. Verify project resources before retrying.`,
      2,
      path,
    );
  return io.read(containedPath(root, path));
}
