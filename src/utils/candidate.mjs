import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { basename, dirname, resolve } from 'node:path/posix';
import { isDeepStrictEqual } from 'node:util';
import {
  assertProjectTarget,
  createDisk,
  inspect,
  walk,
  containedPath,
  portableKey,
  relativePath,
  validPackageVersion,
  PACKAGE_NAME,
  BINARY,
  isTestPath,
} from './index.mjs';

function requireFile(io, file) {
  if (!inspect(io, dirname(file), basename(file), 'file'))
    throw new Error('Missing file: ' + file);
}

const bundledEntry = 'dist/cli.js';

function inspectMetadata(pkg, entry) {
  if (
    pkg.name !== PACKAGE_NAME ||
    pkg.private === true ||
    pkg.license !== 'MIT' ||
    !isDeepStrictEqual(pkg.bin, { [BINARY]: entry }) ||
    !validPackageVersion(pkg.version)
  )
    throw new Error(
      'Invalid target package identity, version, license, or executable.',
    );
  if (
    !Array.isArray(pkg.os) ||
    pkg.os.length !== 2 ||
    !pkg.os.includes('linux') ||
    !pkg.os.includes('darwin')
  )
    throw new Error(
      'Expected Linux and macOS as the supported operating systems.',
    );
  for (const field of [
    'dependencies',
    'optionalDependencies',
    'peerDependencies',
    'bundleDependencies',
    'bundledDependencies',
  ])
    if (
      pkg[field] &&
      (typeof pkg[field] !== 'object' || Object.keys(pkg[field]).length)
    )
      throw new Error('Unexpected runtime dependencies: ' + field);
  if (!Array.isArray(pkg.files) || !pkg.files.length || !pkg.engines?.node)
    throw new Error('Missing package delivery/runtime contract.');
}
function string(buffer) {
  return buffer.toString('utf8').replace(/\0.*$/su, '');
}
function octal(buffer) {
  const value = string(buffer).trim();
  if (!/^[0-7]*$/u.test(value))
    throw new Error('Unsupported tar numeric field.');
  return value ? Number.parseInt(value, 8) : 0;
}
function pax(bytes) {
  const result = {};
  let at = 0;
  while (at < bytes.length) {
    const space = bytes.indexOf(32, at),
      size = Number(bytes.subarray(at, space).toString('ascii'));
    if (
      space < at ||
      !Number.isInteger(size) ||
      size <= space - at + 1 ||
      at + size > bytes.length ||
      bytes[at + size - 1] !== 10
    )
      throw new Error('Malformed tar PAX record.');
    const record = new TextDecoder('utf-8', { fatal: true }).decode(
        bytes.subarray(space + 1, at + size - 1),
      ),
      eq = record.indexOf('=');
    if (eq < 1) throw new Error('Malformed tar PAX key.');
    result[record.slice(0, eq)] = record.slice(eq + 1);
    at += size;
  }
  return result;
}
function readArchive(bytes) {
  const tar = gunzipSync(bytes),
    files = new Map(),
    destinations = new Set();
  let extra = {},
    global = {};
  for (let at = 0; at + 512 <= tar.length;) {
    const block = tar.subarray(at, at + 512);
    at += 512;
    if (block.every((byte) => byte === 0)) {
      if (
        tar.length % 512 ||
        at + 512 > tar.length ||
        tar.subarray(at).some(Boolean)
      )
        throw new Error('Invalid tar ending.');
      return files;
    }
    const expected = octal(block.subarray(148, 156));
    let actual = 0;
    for (let n = 0; n < 512; n++) actual += n >= 148 && n < 156 ? 32 : block[n];
    if (actual !== expected) throw new Error('Invalid tar checksum.');
    const size = octal(block.subarray(124, 136)),
      type = String.fromCharCode(block[156] || 48);
    if (at + size > tar.length) throw new Error('Truncated tar payload.');
    const body = tar.subarray(at, at + size);
    at += Math.ceil(size / 512) * 512;
    if (type === 'x' || type === 'g') {
      const data = pax(body);
      if (type === 'g') global = { ...global, ...data };
      else extra = data;
      continue;
    }
    const prefix = string(block.subarray(345, 500));
    const name =
      extra.path ??
      global.path ??
      [prefix, string(block.subarray(0, 100))].filter(Boolean).join('/');
    extra = {};
    if (type === '5') {
      const directory = relativePath(name.replace(/\/$/u, ''));
      if (
        size ||
        (directory !== 'package' && !directory.startsWith('package/'))
      )
        throw new Error(`Unsafe archive directory: ${name}`);
      continue;
    }
    if (type !== '0' || !relativePath(name).startsWith('package/'))
      throw new Error(`Unsafe archive entry: ${name}`);
    const portable = portableKey(name);
    if (destinations.has(portable))
      throw new Error(`Duplicate archive entry: ${name}`);
    destinations.add(portable);
    files.set(name, {
      bytes: Buffer.from(body),
      mode: octal(block.subarray(100, 108)),
    });
  }
  throw new Error('Missing tar ending.');
}
function inspectArchive(bytes, expected, root, io, canonical) {
  const files = readArchive(bytes),
    pkgEntry = files.get('package/package.json');
  if (!pkgEntry) throw new Error('Archive has no package metadata.');
  const pkg = JSON.parse(pkgEntry.bytes.toString('utf8'));
  inspectMetadata(pkg, bundledEntry);
  if (pkg.version !== expected.version)
    throw new Error('Archive identity does not match the reviewed candidate.');
  // Publishing selects the bundled CLI and drops the checkout-only pnpm pin.
  const published = structuredClone(expected);
  for (const field of ['bin', 'engines']) {
    published[field] = published.publishConfig[field];
    delete published.publishConfig[field];
  }
  for (const field of new Set([
    ...Object.keys(pkg),
    ...Object.keys(published),
  ])) {
    if (!isDeepStrictEqual(pkg[field], published[field]))
      throw new Error(`Archive runtime/publication metadata differs: ${field}`);
  }
  const executable = `package/${pkg.bin[BINARY]}`;
  const required = ['package/README.md', 'package/LICENSE', executable];
  for (const file of required)
    if (!files.has(file)) throw new Error('Missing delivery file: ' + file);
  const bin = files.get(executable);
  if (
    !bin.bytes.toString('utf8').startsWith('#!/usr/bin/env node\n') ||
    (bin.mode & 0o444) === 0 ||
    (bin.mode & 0o7000) !== 0
  )
    throw new Error(
      'Executable shebang/readability or safe archive mode is invalid.',
    );
  // Package managers supply executable permissions at install.
  const prepared = ['README.md', 'LICENSE', ...walk(io, root, 'dist')];
  for (const name of files.keys()) {
    if (isTestPath(name) || /(?:\/node_modules\/|\.ts$|\.map$)/u.test(name))
      throw new Error('Unclosed or source-only support: ' + name);
    if (
      !required.includes(name) &&
      name !== 'package/package.json' &&
      !canonical.has(name.slice('package/'.length))
    )
      throw new Error('File outside the package delivery inventory: ' + name);
  }
  for (const [file, expectedBytes] of canonical) {
    const entry = files.get('package/' + file);
    if (!entry) throw new Error('Missing delivery file: ' + file);
    if (!entry.bytes.equals(expectedBytes))
      throw new Error('Archive bytes differ from canonical build: ' + file);
  }
  if (files.size !== prepared.length + 1)
    throw new Error(
      'Archive inventory differs from the reviewed prepared package.',
    );
  for (const file of prepared)
    if (
      !files
        .get('package/' + file)
        ?.bytes.equals(io.read(containedPath(root, file)))
    )
      throw new Error(
        'Archive bytes differ from the reviewed prepared package: ' + file,
      );
  return {
    files: files.size,
    integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64'),
  };
}
export function validate(start, options = {}, io = createDisk()) {
  const root = resolve(start);
  const file = resolve(root, 'package.json');
  requireFile(io, file);
  const pkg = JSON.parse(Buffer.from(io.read(file)).toString('utf8'));
  inspectMetadata(pkg, 'src/cli.mjs');
  if (!isDeepStrictEqual(pkg.publishConfig?.bin, { [BINARY]: bundledEntry }))
    throw new Error('Invalid publication executable override.');
  if (!isDeepStrictEqual(pkg.publishConfig.engines, { node: pkg.engines.node }))
    throw new Error('Invalid publication engine override.');
  assertProjectTarget(io, root);
  if (Object.hasOwn(pkg, 'workspaces'))
    throw new Error('Expected a source package without workspaces.');
  for (const file of ['README.md', 'LICENSE'])
    requireFile(io, resolve(root, file));
  const candidate = {
    name: pkg.name,
    version: pkg.version,
  };
  if (options.archive) {
    const archive = resolve(options.archive);
    requireFile(io, archive);
    const inspected = inspectArchive(
      io.read(archive),
      pkg,
      root,
      io,
      options.canonical,
    );
    Object.assign(candidate, inspected);
  }
  return { ok: true, root, candidate };
}
