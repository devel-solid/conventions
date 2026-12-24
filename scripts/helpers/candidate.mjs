import { gunzipSync } from 'node:zlib';
import { integrityOf } from './ci.mjs';
import { validateDefaultTemplates } from '../../src/cli/commands/install.mjs';
import { basename, dirname, resolve } from 'node:path/posix';
import {
  assertProjectTarget,
  disk,
  inspect,
  walk,
} from '../../src/cli/helpers/io.mjs';

import { isDeepStrictEqual } from 'node:util';
import {
  containedPath,
  portableKey,
  relativePath,
} from '../../src/cli/helpers/paths.mjs';
import {
  validPackageVersion,
  validateSkill,
} from '../../src/cli/helpers/resources.mjs';
import {
  DISTRIBUTED_SUPPORT,
  DEFAULT_CONVENTIONS,
  PRODUCT_SKILLS,
  PACKAGE_NAME,
  BINARY,
  TEST_PATH,
} from '../../src/cli/helpers/product.mjs';

function requireFile(io, file) {
  if (!inspect(io, dirname(file), basename(file), 'file'))
    throw new Error('Missing file: ' + file);
}

function inspectMetadata(pkg) {
  if (
    pkg.name !== PACKAGE_NAME ||
    pkg.private === true ||
    pkg.license !== 'MIT' ||
    pkg.bin?.[BINARY] !== 'dist/cli.js' ||
    Object.keys(pkg.bin).length !== 1 ||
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
    if (block.every((byte) => byte === 0)) break;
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
    if (type === '5') continue;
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
  return files;
}
function inspectArchive(bytes, expected, root, io) {
  const files = readArchive(bytes),
    pkgEntry = files.get('package/package.json');
  if (!pkgEntry) throw new Error('Archive has no package metadata.');
  const pkg = JSON.parse(pkgEntry.bytes.toString('utf8'));
  inspectMetadata(pkg);
  if (pkg.version !== expected.version)
    throw new Error('Archive identity does not match the reviewed candidate.');
  // pnpm's default packed manifest removes development package-manager metadata
  // and publication hooks, while retaining ordinary and install-time scripts.
  const published = structuredClone(expected);
  delete published.packageManager;
  delete published.pnpm;
  for (const hook of [
    'prepublishOnly',
    'prepack',
    'prepare',
    'postpack',
    'publish',
    'postpublish',
  ])
    delete published.scripts?.[hook];
  for (const field of [
    'type',
    'imports',
    'exports',
    'bin',
    'engines',
    'dependencies',
    'optionalDependencies',
    'bundleDependencies',
    'bundledDependencies',
    'os',
    'cpu',
    'libc',
    'main',
    'files',
    'publishConfig',
    'license',
    'scripts',
    'packageManager',
    'pnpm',
    'private',
  ]) {
    if (!isDeepStrictEqual(pkg[field], published[field]))
      throw new Error(`Archive runtime/publication metadata differs: ${field}`);
  }
  const executable = `package/${pkg.bin[BINARY]}`;
  const templates = Object.values(DEFAULT_CONVENTIONS);
  const templateRoot = 'package/dist/assets/conventions/';
  const required = [
    'package/README.md',
    'package/LICENSE',
    executable,
    ...templates.map((name) => templateRoot + name),
  ];
  for (const file of required)
    if (!files.has(file)) throw new Error(`Missing delivery file: ${file}`);
  validateDefaultTemplates(
    Object.fromEntries(
      templates.map((name) => [name, files.get(templateRoot + name).bytes]),
    ),
  );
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
  const prefix = 'package/dist/assets/skills/';
  for (const path of files.keys()) {
    if (path === 'package/package.json' || required.includes(path)) continue;
    if (!path.startsWith(prefix))
      throw new Error('File outside the package delivery inventory: ' + path);
    const [skill, file] = path.slice(prefix.length).split('/');
    if (!file || !PRODUCT_SKILLS.includes(skill))
      throw new Error('Incorrect operational skill inventory: ' + path);
    if (TEST_PATH.test(path) || /(?:\/node_modules\/|\.ts$|\.map$)/u.test(path))
      throw new Error('Unclosed or source-only skill support: ' + path);
  }
  for (const skill of PRODUCT_SKILLS) {
    const base = `${prefix}${skill}/`,
      entry = files.get(`${base}SKILL.md`);
    if (!entry)
      throw new Error('Incorrect operational skill inventory: ' + skill);
    const data = validateSkill({ 'SKILL.md': entry.bytes }, base).header.fields;
    if (
      data.name !== skill ||
      data.license !== 'MIT' ||
      data.metadata?.generatedBy !== pkg.name ||
      data.metadata?.generatorVersion !== pkg.version
    )
      throw new Error(`Invalid or stale generated skill metadata: ${skill}`);
  }
  for (const [skill, entries] of Object.entries(DISTRIBUTED_SUPPORT))
    for (const entry of entries)
      if (!files.has(`${prefix}${skill}/${entry}`))
        throw new Error(
          `Missing runtime closure: ${skill}/${entry}. Restore the skill sources and rebuild the package.`,
        );
  const prepared = ['README.md', 'LICENSE', ...walk(io, root, 'dist')];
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
    integrity: integrityOf(bytes),
  };
}
export function validate(start, options = {}, io = disk) {
  const root = resolve(start);
  const file = resolve(root, 'package.json');
  requireFile(io, file);
  const pkg = JSON.parse(Buffer.from(io.read(file)).toString('utf8'));
  inspectMetadata(pkg);
  assertProjectTarget(io, root);
  if (Object.hasOwn(pkg, 'workspaces'))
    throw new Error('Expected a source package without workspaces.');
  for (const file of ['README.md', 'LICENSE'])
    requireFile(io, resolve(root, file));
  const candidate = {
    name: pkg.name,
    version: pkg.version,
    tag: `${BINARY}-v${pkg.version}`,
  };
  if (options.archive) {
    const archive = resolve(options.archive);
    requireFile(io, archive);
    const inspected = inspectArchive(io.read(archive), pkg, root, io);
    Object.assign(candidate, inspected);
  }
  return { ok: true, root, candidate };
}
