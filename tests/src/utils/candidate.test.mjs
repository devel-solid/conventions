import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { memory } from '../operations.mjs';
import { validate } from '../../../src/utils/candidate.mjs';
import { completeArchive, tar } from '../archive.mjs';

function candidate() {
  const { pkg, entries } = completeArchive();
  const { root, put, io } = memory();
  for (const { name, body } of entries) put(name.slice(8), body);
  put('package.json', JSON.stringify(pkg));
  const canonical = new Map(
    entries
      .filter((e) => e.name.startsWith('package/dist/'))
      .map(({ name, body }) => [name.slice(8), Buffer.from(body)]),
  );
  const archive = resolve(root, 'release.tgz');
  function inspect(files = entries, source = pkg) {
    put('package.json', JSON.stringify(source));
    put('release.tgz', Buffer.isBuffer(files) ? files : tar(files));
    return validate(root, { archive, canonical }, io).candidate;
  }
  return { root, put, pkg, entries, inspect, io, canonical };
}

test('require the exact source root and reject installed, incomplete or aliased inputs', () => {
  const { root, put, pkg, io, inspect } = candidate();
  const read = (at = root) => validate(at, {}, io);
  assert.throws(() => read(resolve(root, 'dist')), /Missing file/);
  assert.deepEqual(read(), {
    ok: true,
    root,
    candidate: {
      name: pkg.name,
      version: pkg.version,
    },
  });
  for (const dir of [
    'node_modules/conventions',
    'node_modules/@devel-solid/conventions',
  ]) {
    put(dir + '/package.json', JSON.stringify(pkg));
    assert.throws(
      () => read(resolve(root, dir)),
      /installed conventions package/,
    );
  }
  for (const change of [
    { name: 'other' },
    { bin: { conventions: {} } },
    { bin: { conventions: 'other.js' } },
    { private: true },
    { workspaces: [] },
    { license: 'other' },
  ]) {
    put('package.json', JSON.stringify({ ...pkg, ...change }));
    assert.throws(() => read(), /Expected|identity/);
  }
  for (const os of [
    undefined,
    'linux',
    ['linux'],
    ['linux', 'linux'],
    [...pkg.os, 'other'],
  ])
    assert.throws(() => inspect(undefined, { ...pkg, os }), /Linux and macOS/);
  put('README.md', 'file', { nlink: 2 });
  assert.throws(() => inspect(), /Unsafe/);
  put('README.md', 'file');
  put('dist/cli.js', 'file', { kind: 'link' });
  assert.throws(() => inspect(), /Unsafe/);
  put('readme.md', 'alias');
  assert.throws(() => read(), /alias/);
  put('', '', { kind: 'link' });
  assert.throws(() => read(), /without links/);
});

test('tar parsing rejects unsafe names, links, aliases, corruption and missing files', () => {
  const { entries, inspect } = candidate();
  assert.throws(() => inspect(Buffer.from('broken')));
  for (const extra of [
    { name: 'package/../escape' },
    { name: 'package/../escape/', type: '5' },
    { name: 'package/line\nbreak' },
    { name: 'package/link', type: '2' },
    { name: 'package/readme.md' },
  ])
    assert.throws(() => inspect([...entries, extra]), /Unsafe|Duplicate/);
  assert.throws(() => inspect([entries[0]]), /Missing delivery/);
});

test('inspection rejects truncated tar endings and entries after the end marker', () => {
  const { entries, inspect } = candidate();
  const contents = gunzipSync(tar(entries));
  assert.throws(
    () => inspect(gzipSync(contents.subarray(0, -1024))),
    /tar ending/,
  );
  assert.throws(
    () => inspect(gzipSync(Buffer.concat([contents, contents]))),
    /tar ending/,
  );
});

test('UTF-8 PAX lengths and prepared bytes agree, even for a readable non-executable bin', () => {
  const { put, entries, inspect, canonical } = candidate();
  const file = 'dist/assets/skills/conventions-write/café.md';
  put(file, 'Olá');
  canonical.set(file, Buffer.from('Olá'));
  const record = 'path=package/' + file + '\n';
  const size = Buffer.byteLength(record) + 3;
  entries.find((e) => e.name.endsWith('cli.js')).mode = 0o644;
  const result = inspect([
    ...entries,
    { name: 'PaxHeader', type: 'x', body: size + ' ' + record },
    { name: 'fallback', body: 'Olá' },
  ]);
  assert.match(result.integrity, /^sha512-/);
  assert.equal(result.files, entries.length + 1);
});

test('only the checkout exposes the source CLI and overrides the packed executable', () => {
  const { entries, pkg, inspect } = candidate();
  const packed = JSON.parse(entries[0].body);
  assert.equal(inspect().version, pkg.version);
  for (const bin of [packed.bin, { ...pkg.bin, extra: 'src/extra.mjs' }])
    assert.throws(() => inspect(entries, { ...pkg, bin }), /executable/);
  for (const bin of [
    undefined,
    pkg.bin,
    { ...packed.bin, extra: 'dist/extra.js' },
  ])
    assert.throws(
      () => inspect(entries, { ...pkg, publishConfig: { bin } }),
      /override/,
    );
  for (const change of [
    { bin: pkg.bin },
    { bin: { ...packed.bin, extra: 'dist/extra.js' } },
    { publishConfig: pkg.publishConfig },
    { dependencies: { '@devel-solid/conventions-utils': 'workspace:*' } },
  ]) {
    entries[0].body = JSON.stringify({ ...packed, ...change });
    assert.throws(
      () => inspect(),
      /executable|metadata differs|runtime dependencies/,
    );
  }
});

test('the packed manifest preserves Node support without requiring the checkout pnpm version', () => {
  const { entries, pkg, inspect } = candidate();
  const packed = JSON.parse(entries[0].body);
  assert.equal(inspect().version, pkg.version);
  for (const engines of [undefined, pkg.engines, { node: '>=26' }]) {
    assert.throws(
      () =>
        inspect(entries, {
          ...pkg,
          publishConfig: { ...pkg.publishConfig, engines },
        }),
      /engine override/,
    );
  }
  for (const change of [
    { type: 'commonjs' },
    { repository: { type: 'git', url: 'https://example.org/other' } },
    { devDependencies: { other: '1.2.3' } },
    { imports: {} },
    { engines: pkg.engines },
    { engines: { node: '>=26' } },
    { scripts: { ...pkg.scripts, prepack: 'build' } },
    { scripts: { 'dev:alias': pkg.scripts['dev:build'] } },
    { scripts: { 'dev:build': 'changed' } },
    { scripts: { ...pkg.scripts, postinstall: 'extra' } },
    { packageManager: 'pnpm@12.23.0' },
    { pnpm: { overrides: { dependency: 'other' } } },
  ]) {
    entries[0].body = JSON.stringify({ ...packed, ...change });
    assert.throws(() => inspect(), /metadata differs/);
  }
  for (const file of [
    'install',
    'scripts/dev/build.mjs',
    'src/cli.mjs',
    '.githooks/pre-push',
  ]) {
    entries[0].body = JSON.stringify(packed);
    assert.throws(
      () => inspect([...entries, { name: 'package/' + file }]),
      /outside/,
    );
  }
});

test('test support fails inspection even when prepared and packed bytes match', () => {
  const { entries, inspect, put } = candidate();
  const file = 'dist/assets/skills/conventions-write/scripts/tests/data.json';
  put(file, '{}');
  entries.push({ name: 'package/' + file, body: '{}' });
  assert.throws(() => inspect(), /source-only.*tests\/data.json/);
});

test('inspection requires the reviewed default convention bytes and identity', () => {
  for (const id of ['conventions-cli', 'conventions-usage']) {
    const { entries, inspect, put } = candidate();
    const template = entries.find((e) => e.name.endsWith(id + '.md'));
    assert.throws(
      () => inspect(entries.filter((e) => e !== template)),
      /Missing delivery file/,
    );
    template.body += 'Changed text.\n';
    assert.throws(() => inspect(), /bytes differ/);
    template.body = template.body.replace(id, 'other');
    put(template.name.slice(8), template.body);
    assert.throws(() => inspect(), /bytes differ from canonical/);
  }
  const { entries, inspect } = candidate();
  assert.throws(
    () =>
      inspect([
        ...entries,
        { name: 'package/dist/assets/conventions/extra.md' },
      ]),
    /outside/,
  );
});

test('the inspected archive must contain exactly the prepared files and complete stamped skills', () => {
  const { entries, inspect, put, pkg } = candidate();
  assert.equal(inspect().version, pkg.version);
  for (const path of [
    'conventions-optimize/SKILL.md',
    'conventions-write/SKILL.md',
    'conventions-optimize/scripts/validate.mjs',
    'conventions-optimize/scripts/sync.mjs',
    'conventions-write/scripts/validate.mjs',
    'conventions-write/scripts/sync.mjs',
    'review-conventions.mjs',
    'scripts/THIRD-PARTY-NOTICES.txt',
    'refactoring-examples.md',
    'scripts/lib/index.mjs',
  ])
    assert.throws(
      () => inspect(entries.filter((e) => !e.name.endsWith(path))),
      /Missing delivery file/,
    );
  for (const file of [
    'unknown-skill/SKILL.md',
    'unknown-skill/scripts/check.mjs',
    'unowned.mjs',
    'conventions-write/scripts/extra.mjs',
    'conventions-write/index.map',
    'conventions-write/scripts/extra.test.mjs',
  ])
    assert.throws(
      () =>
        inspect([...entries, { name: 'package/dist/assets/skills/' + file }]),
      /inventory|source-only/,
    );
  assert.throws(
    () => inspect([...entries, { name: 'package/dist/assets/extra.md' }]),
    /outside/,
  );
  const lib = entries.find((e) => e.name.endsWith('lib/index.mjs'));
  lib.body += 'changed';
  assert.throws(() => inspect(), /bytes differ/);
  put(lib.name.slice(8), lib.body);
  const skill = entries.find((e) => e.name.endsWith('/SKILL.md'));
  const original = skill.body;
  function stamp(body) {
    skill.body = body;
    put(skill.name.slice(8), body);
    return inspect();
  }
  assert.throws(
    () => stamp(original.replace(pkg.version, '0.1.0')),
    /bytes differ from canonical/,
  );
});

test('even a matched source and archive cannot introduce private runtime dependencies', () => {
  for (const field of [
    'dependencies',
    'optionalDependencies',
    'peerDependencies',
    'bundleDependencies',
    'bundledDependencies',
  ]) {
    const { pkg, entries, inspect } = candidate();
    pkg[field] = { '@devel-solid/conventions-skills': 'workspace:*' };
    entries[0].body = JSON.stringify(pkg);
    assert.throws(() => inspect(), /Unexpected runtime dependencies/);
  }
});

test('a resource omitted from both dist and the tarball still fails inspection', () => {
  const { root, entries, inspect, io } = candidate();
  const missing = entries.find(({ name }) =>
    name.endsWith('review-conventions.mjs'),
  );
  io.unlink(resolve(root, missing.name.slice(8)));
  assert.throws(
    () => inspect(entries.filter((e) => e !== missing)),
    /Missing delivery file/,
  );
});
