import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { basename, resolve } from 'node:path/posix';
import { regular, checkPath } from './lib.mjs';
import * as nodeFs from 'node:fs';
import { validateSkill } from '../../../../src/content.mjs';
import {
  DISTRIBUTED_SUPPORT,
  PRODUCT_SKILLS,
  PACKAGE_NAME,
  BINARY,
} from '../../../../src/product.mjs';

export function inspectMetadata(pkg) {
  if (
    pkg.name !== PACKAGE_NAME ||
    pkg.private === true ||
    pkg.license !== 'MIT' ||
    pkg.bin?.[BINARY] !== 'dist/cli.js' ||
    Object.keys(pkg.bin).length !== 1 ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u.test(
      pkg.version,
    )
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
  return pkg;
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
export function readArchive(bytes) {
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
    if (
      type !== '0' ||
      !name.startsWith('package/') ||
      /[\x00-\x1f]/u.test(name) ||
      name.split('/').some((part) => !part || part === '.' || part === '..')
    )
      throw new Error(`Unsafe archive entry: ${name}`);
    const portable = name.normalize('NFC').toLowerCase();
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
export function preparedFiles(root, io = nodeFs) {
  const result = new Map();
  function collect(relative) {
    const absolute = resolve(root, relative);
    checkPath(root, absolute, io);
    const stat = io.lstatSync(absolute);
    if (stat.isDirectory()) {
      for (const name of io.readdirSync(absolute).sort())
        collect(`${relative}/${name}`);
    } else {
      regular(absolute, io);
      result.set(`package/${relative}`, Buffer.from(io.readFileSync(absolute)));
    }
  }
  collect('dist');
  collect('README.md');
  collect('LICENSE');
  return result;
}
export function inspectArchive(bytes, expected, prepared) {
  const files = readArchive(bytes),
    pkgEntry = files.get('package/package.json');
  if (!pkgEntry) throw new Error('Archive has no package metadata.');
  const pkg = JSON.parse(pkgEntry.bytes.toString('utf8'));
  inspectMetadata(pkg);
  if (pkg.name !== expected.name || pkg.version !== expected.version)
    throw new Error('Archive identity does not match the reviewed candidate.');
  // pnpm's default packed manifest removes development package-manager metadata
  // and publication hooks, while retaining ordinary and install-time scripts.
  const publishedScripts = expected.scripts && { ...expected.scripts };
  for (const hook of [
    'prepublishOnly',
    'prepack',
    'prepare',
    'postpack',
    'publish',
    'postpublish',
  ])
    if (publishedScripts) delete publishedScripts[hook];
  const stable = (value) =>
    JSON.stringify(value, function (_key, item) {
      return item && typeof item === 'object' && !Array.isArray(item)
        ? Object.fromEntries(
            Object.entries(item).sort(([a], [b]) => a.localeCompare(b)),
          )
        : item;
    });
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
    const published =
      field === 'scripts'
        ? publishedScripts
        : ['packageManager', 'pnpm'].includes(field)
          ? undefined
          : expected[field];
    if (stable(pkg[field]) !== stable(published))
      throw new Error(`Archive runtime/publication metadata differs: ${field}`);
  }
  for (const file of [
    'package/README.md',
    'package/LICENSE',
    `package/${pkg.bin[BINARY]}`,
  ])
    if (!files.has(file)) throw new Error(`Missing delivery file: ${file}`);
  const bin = files.get(`package/${pkg.bin[BINARY]}`);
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
    if (
      ![
        'package/package.json',
        'package/README.md',
        'package/LICENSE',
        `package/${pkg.bin[BINARY]}`,
      ].includes(path) &&
      !path.startsWith(prefix)
    )
      throw new Error(`File outside the package delivery inventory: ${path}`);
    if (!path.startsWith(prefix)) continue;
    const parts = path.slice(prefix.length).split('/');
    if (parts.length < 2 || !PRODUCT_SKILLS.includes(parts[0]))
      throw new Error(`Incorrect operational skill inventory: ${path}`);
  }
  const actual = [...files.keys()]
    .filter(
      (path) =>
        path.startsWith(prefix) &&
        path.slice(prefix.length).split('/').length === 2 &&
        basename(path) === 'SKILL.md',
    )
    .map((path) => path.slice(prefix.length).split('/')[0])
    .sort();
  if (JSON.stringify(actual) !== JSON.stringify([...PRODUCT_SKILLS].sort()))
    throw new Error('Incorrect operational skill inventory.');
  for (const skill of PRODUCT_SKILLS) {
    const base = `${prefix}${skill}/`,
      entry = files.get(`${base}SKILL.md`),
      data = validateSkill({ 'SKILL.md': entry.bytes }, base).header.fields;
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
        throw new Error(`Missing runtime closure: ${skill}/${entry}`);
  if (prepared) {
    const expectedPaths = [...prepared.keys(), 'package/package.json'].sort();
    if (
      JSON.stringify([...files.keys()].sort()) !== JSON.stringify(expectedPaths)
    )
      throw new Error(
        'Archive inventory differs from the reviewed prepared package.',
      );
    for (const [file, content] of prepared)
      if (!files.get(file).bytes.equals(content))
        throw new Error(
          `Archive bytes differ from the reviewed prepared package: ${file}`,
        );
  }
  for (const path of files.keys()) {
    if (
      path.startsWith(prefix) &&
      /(?:\/node_modules\/|\.ts$|\.map$)/u.test(path)
    )
      throw new Error(`Unclosed or source-only skill support: ${path}`);
  }
  return {
    name: pkg.name,
    version: pkg.version,
    tag: `${BINARY}-v${pkg.version}`,
    files: files.size,
    integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
  };
}
