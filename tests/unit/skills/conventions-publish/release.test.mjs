import {
  checkTag,
  ensureTag,
} from '../../../../.agents/skills/conventions-publish/scripts/release-tag.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, dirname } from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  packageRoot,
  regular,
  checkPath,
} from '../../../../.agents/skills/conventions-publish/scripts/lib.mjs';
import {
  parseArgs,
  verifyPack,
  validate,
} from '../../../../.agents/skills/conventions-publish/scripts/check.mjs';
import {
  inspectArchive,
  inspectMetadata,
  readArchive,
} from '../../../../.agents/skills/conventions-publish/scripts/candidate.mjs';

import {
  increases,
  requireUnused,
  planPush,
} from '../../../../.agents/skills/conventions-publish/scripts/release.mjs';
import { shouldUpload } from '../../../../.agents/skills/conventions-publish/scripts/verify-published.mjs';

const root = resolve('fixture');
function memory(entries) {
  const files = new Map(
    Object.entries(entries).map(([path, value]) => [
      resolve(root, path),
      value,
    ]),
  );
  const dirs = new Set([root]);
  for (const file of files.keys())
    for (let dir = dirname(file); !dirs.has(dir); dir = dirname(dir)) {
      dirs.add(dir);
      if (dirname(dir) === dir) break;
    }
  return {
    existsSync: (path) => files.has(resolve(path)) || dirs.has(resolve(path)),
    readFileSync(path) {
      if (!files.has(resolve(path))) throw new Error('missing file');
      return files.get(resolve(path));
    },
    realpathSync: (path) => resolve(path),
    lstatSync(path) {
      if (!files.has(resolve(path)) && !dirs.has(resolve(path)))
        throw new Error('missing path');
      return {
        isFile: () => files.has(resolve(path)),
        isDirectory: () => dirs.has(resolve(path)),
        isSymbolicLink: () => false,
        nlink: 1,
      };
    },
  };
}

test('release discovery verifies the public source root and package executable', () => {
  const entries = {
    'package.json': JSON.stringify({
      name: '@devel-solid/conventions',
      bin: { conventions: 'dist/cli.js' },
    }),
    'project-settings.yml': 'unrelated data',
  };
  assert.equal(packageRoot(resolve(root, 'src'), memory(entries)), root);
  for (const pkg of [
    { private: true, workspaces: ['legacy-package'] },
    { name: '@example/other', bin: { conventions: 'dist/cli.js' } },
    { name: '@devel-solid/conventions', bin: { conventions: {} } },
    { name: '@devel-solid/conventions', bin: { conventions: 'other.js' } },
    {
      name: '@devel-solid/conventions',
      bin: { conventions: 'dist/cli.js' },
      private: true,
    },
    {
      name: '@devel-solid/conventions',
      bin: { conventions: 'dist/cli.js' },
      workspaces: [],
    },
  ])
    assert.throws(
      () => packageRoot(root, memory({ 'package.json': JSON.stringify(pkg) })),
      /Expected/,
    );
});

test('release discovery rejects installed packages and aliased metadata', () => {
  const pkg = JSON.stringify({
    name: '@devel-solid/conventions',
    bin: { conventions: 'dist/cli.js' },
  });
  for (const location of [
    'node_modules/@devel-solid/conventions',
    'node_modules/conventions',
  ]) {
    const io = memory({ [`${location}/package.json`]: pkg });
    assert.throws(
      () => packageRoot(resolve(root, location, 'nested'), io),
      /Expected/,
    );
  }
  const io = memory({ 'package.json': pkg });
  assert.throws(
    () =>
      packageRoot(root, { ...io, realpathSync: () => resolve(root, 'alias') }),
    /Unsafe/,
  );
});

test('candidate validation reads metadata and delivery documents from the public root', () => {
  const io = memory({
    'package.json': JSON.stringify({
      name: '@devel-solid/conventions',
      version: '0.4.0',
      license: 'MIT',
      bin: { conventions: 'dist/cli.js' },
      files: ['dist'],
      os: ['linux', 'darwin'],
      engines: { node: '^22.0.0' },
    }),
    'README.md': '# Package',
    LICENSE: 'MIT',
  });
  assert.deepEqual(validate(resolve(root, 'src'), {}, io), {
    ok: true,
    root,
    candidate: {
      name: '@devel-solid/conventions',
      version: '0.4.0',
      tag: 'conventions-v0.4.0',
    },
  });
});

test('release file inspection rejects escapes, linked files and aliased paths', () => {
  const file = resolve(root, 'README.md');
  const io = memory({ 'README.md': '# Package' });
  assert.equal(checkPath(root, file, io), file);
  assert.throws(
    () => checkPath(root, resolve(root, '../outside'), io),
    /escapes/,
  );
  const linked = {
    ...io,
    lstatSync: (path) => ({ ...io.lstatSync(path), nlink: 2 }),
  };
  assert.throws(() => regular(file, linked), /Unsafe regular/);
  assert.throws(() => checkPath(root, file, linked), /Aliased/);
  assert.throws(
    () =>
      checkPath(root, file, {
        ...io,
        realpathSync: () => resolve(root, 'different'),
      }),
    /Aliased/,
  );
});

test('release argument parsing accepts only unique supported options with values', () => {
  assert.deepEqual(
    parseArgs(['--repo-root', '.', '--archive', 'candidate.tgz']),
    {
      '--repo-root': '.',
      '--archive': 'candidate.tgz',
    },
  );
  for (const args of [
    ['--unknown', '.'],
    ['--package'],
    ['--package', '--archive'],
    ['--package', 'conventions'],
    ['--archive', 'x', '--archive', 'y'],
  ])
    assert.throws(() => parseArgs(args), /Invalid or repeated/);
});

function tar(entries) {
  const parts = [];
  for (const { name, body = '', type = '0', mode = 0o644 } of entries) {
    const payload = Buffer.from(body),
      header = Buffer.alloc(512);
    header.write(name, 0, 100);
    header.write(mode.toString(8).padStart(7, '0') + '\0', 100, 8);
    header.write(payload.length.toString(8).padStart(11, '0') + '\0', 124, 12);
    header.fill(32, 148, 156);
    header[156] = type.charCodeAt(0);
    const sum = header.reduce((a, b) => a + b, 0);
    header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
    parts.push(
      header,
      payload,
      Buffer.alloc((512 - (payload.length % 512)) % 512),
    );
  }
  return gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]));
}

test('candidate metadata and tar parsing reject wrong identities, aliases, duplicate paths and corruption', () => {
  const pkg = {
    name: '@devel-solid/conventions',
    version: '0.4.0',
    license: 'MIT',
    bin: { conventions: 'dist/cli.js' },
    files: ['dist'],
    os: ['linux', 'darwin'],
    engines: { node: '^22.0.0' },
  };
  inspectMetadata(pkg);
  for (const os of [
    undefined,
    'linux',
    ['linux'],
    ['linux', 'linux'],
    [...pkg.os, 'other'],
  ])
    assert.throws(() => inspectMetadata({ ...pkg, os }), /Linux and macOS/);
  assert.throws(() => inspectMetadata({ ...pkg, private: true }), /identity/);
  assert.throws(
    () => inspectMetadata({ ...pkg, name: 'conventions-monorepo' }),
    /identity/,
  );
  assert.equal(
    readArchive(tar([{ name: 'package/README.md', body: 'Hello' }]))
      .get('package/README.md')
      .bytes.toString(),
    'Hello',
  );
  for (const entries of [
    [{ name: 'package/../escaped' }],
    [{ name: 'package/line\nbreak' }],
    [{ name: 'package/link', type: '2' }],
    [{ name: 'package/A' }, { name: 'package/a' }],
  ])
    assert.throws(() => readArchive(tar(entries)), /Unsafe|Duplicate/);
  const broken = Buffer.from('invalid');
  assert.throws(() => readArchive(broken));
  assert.throws(
    () =>
      inspectArchive(
        tar([{ name: 'package/package.json', body: JSON.stringify(pkg) }]),
        pkg,
      ),
    /Missing delivery/,
  );
});

test('tar PAX paths count UTF-8 bytes rather than JavaScript characters', () => {
  const record = 'path=package/café.md\n';
  let size = Buffer.byteLength(record) + 2;
  while (size !== Buffer.byteLength(record) + String(size).length + 1)
    size = Buffer.byteLength(record) + String(size).length + 1;
  const archive = tar([
    { name: 'PaxHeader', type: 'x', body: `${size} ${record}` },
    { name: 'fallback', body: 'UTF-8' },
  ]);
  assert.equal(
    readArchive(archive).get('package/café.md').bytes.toString(),
    'UTF-8',
  );
});

function consumerArchive() {
  const pkg = {
    name: '@devel-solid/conventions',
    version: '0.4.0',
    type: 'module',
    imports: {
      '#engine': './dist/assets/skills/conventions-build/scripts/lib/index.mjs',
    },
    license: 'MIT',
    bin: { conventions: 'dist/cli.js' },
    files: ['dist'],
    os: ['linux', 'darwin'],
    engines: { node: '^22.0.0' },
  };
  const entries = [
    { name: 'package/package.json', body: JSON.stringify(pkg) },
    { name: 'package/README.md', body: '# conventions' },
    { name: 'package/LICENSE', body: 'MIT' },
    { name: 'package/dist/cli.js', body: '#!/usr/bin/env node\n', mode: 0o755 },
  ];
  for (const id of [
    'conventions-write',
    'conventions-build',
    'conventions-optimize',
  ]) {
    entries.push({
      name: `package/dist/assets/skills/${id}/SKILL.md`,
      body: `---\nname: ${id}\ndescription: Perform the operation.\nlicense: MIT\nmetadata:\n  generatedBy: "${pkg.name}"\n  generatorVersion: ${pkg.version}\n---\n# Operation\n`,
    });
  }
  return { pkg, entries };
}

function completeArchive() {
  const { pkg, entries } = consumerArchive();
  for (const path of [
    'conventions-build/scripts/THIRD-PARTY-NOTICES.txt',
    'conventions-write/references/writing-examples.md',
    'conventions-build/scripts/build-agents.mjs',
    'conventions-build/scripts/lib/index.mjs',
    'conventions-optimize/references/refactoring-examples.md',
    'conventions-optimize/scripts/review-conventions.mjs',
  ])
    entries.push({
      name: `package/dist/assets/skills/${path}`,
      body: path.endsWith('.md')
        ? '# Writing examples\n'
        : 'export const valid = true;\n',
    });
  return { pkg, entries };
}

test('archive inspection accepts only valid optional skill compatibility text', () => {
  const { pkg, entries } = completeArchive();
  const skill = entries.find((entry) => entry.name.endsWith('/SKILL.md'));
  const original = skill.body;
  const inspect = (value) => {
    skill.body = original.replace(
      'license:',
      'compatibility: ' + JSON.stringify(value) + '\nlicense:',
    );
    return inspectArchive(tar(entries), pkg);
  };
  assert.equal(inspect('📝'.repeat(500)).version, pkg.version);
  for (const invalid of ['  ', 42, 'a'.repeat(501)])
    assert.throws(() => inspect(invalid), /compatibility/);
});

test('release inspection requires complete skill trees and compares every prepared byte', () => {
  const { pkg, entries } = completeArchive();
  assert.throws(
    () => inspectArchive(tar(consumerArchive().entries), pkg),
    /Missing runtime closure/,
  );
  const prepared = new Map(
    entries
      .filter((entry) => entry.name !== 'package/package.json')
      .map((entry) => [entry.name, Buffer.from(entry.body)]),
  );
  const artifact = inspectArchive(tar(entries), pkg, prepared);
  assert.equal(artifact.version, '0.4.0');
  assert.match(artifact.integrity, /^sha512-/);
  const source = {
    ...pkg,
    packageManager: 'pnpm@12.23.0',
    scripts: {
      build: 'node build.mjs',
      prepublish: 'node legacy-build.mjs',
      prepublishOnly: 'node publication-check.mjs',
      prepack: 'pnpm run build',
      prepare: 'node prepare.mjs',
      postpack: 'node packed.mjs',
      publish: 'node published.mjs',
      postpublish: 'node postpublish.mjs',
    },
  };
  const published = {
    ...pkg,
    scripts: {
      build: source.scripts.build,
      prepublish: source.scripts.prepublish,
    },
  };
  const manifestArchive = (manifest) =>
    tar(
      entries.map((entry) =>
        entry.name === 'package/package.json'
          ? { ...entry, body: JSON.stringify(manifest) }
          : entry,
      ),
    );
  assert.equal(
    inspectArchive(manifestArchive(published), source, prepared).version,
    pkg.version,
  );
  assert.throws(
    () =>
      inspectArchive(
        manifestArchive({ ...published, os: ['linux'] }),
        source,
        prepared,
      ),
    /Linux and macOS/,
  );
  for (const unexpected of [
    {
      ...published,
      scripts: { ...published.scripts, prepack: source.scripts.prepack },
    },
    { ...published, scripts: { build: 'node changed.mjs' } },
    { ...published, scripts: { build: source.scripts.build } },
    {
      ...published,
      scripts: { ...published.scripts, postinstall: 'node unreviewed.mjs' },
    },
    { ...published, packageManager: source.packageManager },
    { ...published, pnpm: { overrides: { dependency: 'other' } } },
  ])
    assert.throws(
      () => inspectArchive(manifestArchive(unexpected), source, prepared),
      /Archive runtime\/publication metadata differs/,
    );
  assert.throws(
    () =>
      inspectArchive(
        tar(
          entries.filter(
            (entry) =>
              entry.name !==
              'package/dist/assets/skills/conventions-optimize/scripts/review-conventions.mjs',
          ),
        ),
        pkg,
      ),
    /Missing runtime closure: conventions-optimize\/scripts\/review-conventions\.mjs/,
  );
  assert.throws(
    () =>
      inspectArchive(
        tar(
          entries.filter(
            (entry) =>
              entry.name !==
              'package/dist/assets/skills/conventions-optimize/SKILL.md',
          ),
        ),
        pkg,
      ),
    /Incorrect operational skill inventory/,
  );
  assert.throws(
    () =>
      inspectArchive(
        tar(
          entries.filter(
            (entry) =>
              entry.name !==
              'package/dist/assets/skills/conventions-optimize/references/refactoring-examples.md',
          ),
        ),
        pkg,
      ),
    /Missing runtime closure/,
  );
  assert.throws(
    () =>
      inspectArchive(
        tar([
          ...entries,
          {
            name: 'package/dist/assets/skills/unknown-skill/SKILL.md',
            body: '# Unowned',
          },
        ]),
        pkg,
      ),
    /Incorrect operational skill inventory/,
  );
  for (const path of ['unknown-skill/scripts/check.mjs', 'unowned.mjs'])
    assert.throws(
      () =>
        inspectArchive(
          tar([
            ...entries,
            {
              name: `package/dist/assets/skills/${path}`,
              body: 'export const orphan = true;\n',
            },
          ]),
          pkg,
        ),
      /Incorrect operational skill inventory/,
    );
  assert.throws(
    () =>
      inspectArchive(
        tar([
          ...entries,
          {
            name: 'package/dist/assets/extra.md',
            body: '# Unowned',
          },
        ]),
        pkg,
      ),
    /File outside the package delivery inventory/,
  );
  const readableBin = entries.map((entry) =>
    entry.name === 'package/dist/cli.js' ? { ...entry, mode: 0o644 } : entry,
  );
  assert.equal(
    inspectArchive(tar(readableBin), pkg, prepared).version,
    '0.4.0',
  );
  for (const changedPackage of [
    { ...pkg, type: 'commonjs' },
    { ...pkg, imports: {} },
    { ...pkg, scripts: { postinstall: 'unreviewed' } },
  ]) {
    const changedMetadata = entries.map((entry) =>
      entry.name === 'package/package.json'
        ? { ...entry, body: JSON.stringify(changedPackage) }
        : entry,
    );
    assert.throws(
      () => inspectArchive(tar(changedMetadata), pkg, prepared),
      /Archive runtime\/publication metadata differs/,
    );
  }
  const changed = entries.map((entry) =>
    entry.name ===
    'package/dist/assets/skills/conventions-build/scripts/lib/index.mjs'
      ? { ...entry, body: 'changed' }
      : entry,
  );
  assert.throws(
    () => inspectArchive(tar(changed), pkg, prepared),
    /Archive bytes differ/,
  );
  assert.throws(
    () =>
      inspectArchive(
        tar([
          ...entries,
          {
            name: 'package/dist/assets/skills/conventions-build/scripts/extra.mjs',
            body: 'extra',
          },
        ]),
        pkg,
        prepared,
      ),
    /Archive inventory differs/,
  );
});

test('version comparison distinguishes numeric advances, equality and regressions', () => {
  for (const [before, after] of [
    ['1.0.9', '1.0.10'],
    ['1.9.12', '1.10.0'],
    ['1.99.99', '2.0.0'],
  ]) {
    assert.equal(increases(before, after), true);
    assert.equal(increases(after, after), false);
    assert.throws(() => increases(after, before), /regression/);
  }
  for (const invalid of [
    null,
    1,
    '',
    '1.02.3',
    '1.2',
    '1.0.0-beta',
    'v1.2.3',
    '9007199254740992.0.0',
  ]) {
    assert.throws(() => increases(invalid, '1.2.3'));
    assert.throws(() => increases('1.2.3', invalid));
  }
});

const registry = {
  name: '@devel-solid/conventions',
  'dist-tags': { latest: '1.0.9' },
  versions: { '1.0.9': {}, '1.1.0': {} },
};
test('a new version must be free on GitHub and npm and newer than latest', () => {
  requireUnused('1.0.10', registry, false);
  assert.throws(() => requireUnused('1.0.10', registry, true), /Occupied/);
  assert.throws(() => requireUnused('1.1.0', registry, false), /Occupied/);
  assert.throws(() => requireUnused('1.0.8', registry, false), /regression/);
  assert.throws(() => requireUnused('1.0.10', {}, false));
});

test('only a protected main push with a merged PR for this exact increase is eligible', () => {
  const before = 'a'.repeat(40),
    after = 'b'.repeat(40);
  const env = {
    GITHUB_REF_PROTECTED: 'true',
    GITHUB_SHA: after,
    GITHUB_REPOSITORY: 'devel-solid/conventions',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_EVENT_NAME: 'push',
  };
  const event = { before, after, ref: env.GITHUB_REF, forced: false };
  const pr = {
    merged_at: '2026-10-15',
    merge_commit_sha: after,
    base: { ref: 'main', repo: { full_name: env.GITHUB_REPOSITORY } },
  };
  const versionAt = (sha) => ({ [before]: '1.0.9', [after]: '1.0.10' })[sha];
  const check = (
    environment = {},
    payload = {},
    read = versionAt,
    pulls = [pr],
  ) =>
    planPush(
      { ...env, ...environment },
      { ...event, ...payload },
      read,
      (sha) => {
        assert.equal(sha, after);
        return pulls;
      },
    );
  assert.equal(check(), pr);
  assert.throws(() => check({}, {}, versionAt, [pr, pr]), /merged PR/);
  assert.throws(() => check({}, {}, () => '1.0.9'), /advance main/);
  for (const key of Object.keys(env))
    assert.throws(() => check({ [key]: 'other' }));
  assert.throws(() => check({ GITHUB_REF: 'refs/tags/conventions-v1.0.10' }));
  for (const payload of [
    { forced: true },
    { ref: 'refs/heads/dev' },
    { before: undefined },
    { after: before },
    { before: '0'.repeat(40) },
    { before: 'c'.repeat(40) },
  ])
    assert.throws(() => check({}, payload));
  for (const version of ['0.1.0', '1.2', 'bad'])
    assert.throws(() =>
      check({}, {}, (sha) => (sha === after ? version : versionAt(sha))),
    );
  for (const pulls of [
    [],
    [{ ...pr, merged_at: null }],
    [{ ...pr, merge_commit_sha: before }],
    [{ ...pr, base: { ...pr.base, ref: 'branch' } }],
    [{ ...pr, base: { ref: 'main', repo: { full_name: 'other' } } }],
  ])
    assert.throws(() => check({}, {}, versionAt, pulls), /merged PR/);
});
test('pack evidence must agree with the inspected archive and its generated stamps', () => {
  const { pkg, entries } = completeArchive();
  const candidate = inspectArchive(tar(entries), pkg);
  const packed = { ...candidate, filename: resolve('candidate.tgz') };
  verifyPack(packed, candidate, 'candidate.tgz');
  for (const key of ['filename', 'name', 'version', 'integrity'])
    assert.throws(() =>
      verifyPack({ ...packed, [key]: 'other' }, candidate, 'candidate.tgz'),
    );
  const entry = entries.find((item) => item.name.endsWith('/SKILL.md'));
  entry.body = entry.body.replace(
    'generatorVersion: ' + pkg.version,
    'generatorVersion: 0.1.0',
  );
  assert.throws(() => inspectArchive(tar(entries), pkg), /stale generated/);
});
const candidate = {
  version: '1.0.10',
  commit: 'c'.repeat(40),
  integrity: 'sha512-' + 'a'.repeat(86) + '==',
};
const listing = 'd'.repeat(40) + '\trefs/tags/conventions-v1.0.10';
const annotation = `object ${candidate.commit}\ntype commit\ntag conventions-v1.0.10\ntagger Bot\n\nIntegrity: ${candidate.integrity}\n`;
test('an inspected version receives one annotated tag, then retries only inspect the remote', () => {
  let remote = '';
  const mutations = [];
  const git = (args) => {
    if (args[0] === 'ls-remote') return remote;
    if (args[0] === 'cat-file') {
      assert.deepEqual(args, ['cat-file', 'tag', 'd'.repeat(40)]);
      return annotation;
    }
    mutations.push(args);
    if (args[0] === 'push') remote = listing;
  };
  ensureTag(candidate, git);
  ensureTag(candidate, git);
  assert.equal(mutations.length, 2);
  assert.deepEqual(mutations[0].slice(4), [
    'tag',
    '-a',
    'conventions-v1.0.10',
    candidate.commit,
    '-m',
    'Conventions 1.0.10\n\nIntegrity: ' + candidate.integrity,
  ]);
  assert.deepEqual(mutations[1], [
    'push',
    'origin',
    'refs/tags/conventions-v1.0.10',
  ]);
});
test('missing, conflicting, lightweight or stale tag evidence cannot authorize delivery', () => {
  for (const key of Object.keys(candidate))
    assert.throws(() => checkTag({ ...candidate, [key]: undefined }, () => ''));
  for (const value of [
    '',
    annotation.replace(candidate.commit, 'e'.repeat(40)),
    annotation.replace('1.0.10', '1.0.9'),
    annotation.replace('Integrity:', 'Hash:'),
    annotation.replace('sha512-a', 'sha512-b'),
    annotation.repeat(2),
  ]) {
    const calls = [];
    assert.throws(() =>
      ensureTag(candidate, ([cmd]) => {
        calls.push(cmd);
        return cmd === 'ls-remote' ? listing : value;
      }),
    );
    assert.deepEqual(calls, ['ls-remote', 'cat-file']);
  }
  assert.throws(
    () => ensureTag(candidate, () => listing.replace('1.0.10', '1.0.11')),
    /regression/,
  );
  assert.throws(() => ensureTag(candidate, () => ''), /unconfirmed/);
});

test('serialized candidates use fresh npm evidence even if an older retry runs last', () => {
  const noHistory = () => assert.fail('first attempt');
  const version = '1.0.10';
  assert.equal(shouldUpload(version, registry, false, 1, noHistory), true);
  const advanced = { ...registry, 'dist-tags': { latest: '1.1.0' } };
  assert.throws(
    () => shouldUpload(version, advanced, false, 1, noHistory),
    /regression/,
  );
  assert.throws(
    () => shouldUpload(version, advanced, true, 2, () => true),
    /regression/,
  );
  assert.equal(shouldUpload('1.0.9', advanced, true, 2, noHistory), false);
  assert.throws(
    () => shouldUpload('1.0.9', advanced, false, 1, noHistory),
    /no remote/,
  );
  assert.equal(shouldUpload('1.2.0', advanced, false, 1, noHistory), true);
});
