import { PACKAGE_NAME, BINARY } from './product.mjs';
import * as fs from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path/posix';

import { EngineError, containedPath, portableKey } from './paths.mjs';

export function createDisk() {
  return {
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
}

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
// Share directory listings only within one read pass. Always check file types
// and link counts against the backing adapter, even on the second read.
export function createReadView(io) {
  if (io.listing) return io;
  const directories = new Map();
  function listing(path) {
    if (!directories.has(path)) {
      const names = io.names(path);
      directories.set(path, { names, groups: Map.groupBy(names, portableKey) });
    }
    return directories.get(path);
  }
  return {
    info: (path) => io.info(path),
    read: (path) => io.read(path),
    names: (path) => listing(path).names,
    listing,
  };
}

function checkAlias(path, alias) {
  if (alias)
    throw new EngineError(
      'PATH_ALIAS',
      `Portable path alias: ${path} conflicts with ${alias}.`,
      2,
      path,
    );
}

function checkEntry(info, path, kind, bundled) {
  if (!info) return;
  if (
    info.kind === 'link' ||
    info.kind === 'other' ||
    (info.kind === 'file' && info.nlink > 1 && !bundled)
  )
    throw new EngineError(
      'PATH_UNSAFE',
      `Unsafe link or special file: ${path}.`,
      2,
      path,
    );
  if (kind && info.kind !== kind)
    throw new EngineError('PATH_TYPE', `Expected a ${kind}: ${path}.`, 2, path);
  return info;
}

export function inspect(io, root, path, expected, bundled = false) {
  checkRoot(io, root);
  containedPath(root, path);
  let current = root;
  const parts = path.split('/');
  for (const [index, part] of parts.entries()) {
    const key = portableKey(part);
    const alias = io.listing
      ? io
          .listing(current)
          .groups.get(key)
          ?.find((name) => name !== part)
      : io
          .names(current)
          .find((name) => name !== part && portableKey(name) === key);
    checkAlias(path, alias);
    current = join(current, part);
    const leaf = index === parts.length - 1;
    const info = checkEntry(
      io.info(current),
      path,
      leaf ? expected : 'directory',
      bundled && leaf,
    );
    if (!info || leaf) return info;
  }
}

export function walk(io, root, directory, options = {}) {
  if (!inspect(io, root, directory, 'directory')) return [];
  const files = [];
  const view = createReadView(io);
  function visit(dir) {
    const { names, groups } = view.listing(containedPath(root, dir));
    for (const name of names.toSorted()) {
      const path = `${dir}/${name}`;
      checkAlias(
        path,
        groups.get(portableKey(name)).find((other) => other !== name),
      );
      const info = checkEntry(
        io.info(containedPath(root, path)),
        path,
        undefined,
        options.bundled,
      );
      if (info?.kind === 'directory') visit(path);
      else if (info?.kind === 'file') files.push(path);
    }
    options.directories?.push(dir);
  }
  visit(directory);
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
