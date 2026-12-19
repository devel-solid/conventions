import { verifyTag } from '../../.agents/skills/conventions-publish/scripts/release-tag.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, dirname } from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  packageRoot,
  regular,
  checkPath,
} from '../../.agents/skills/conventions-publish/scripts/lib.mjs';
import {
  parseArgs,
  validate,
} from '../../.agents/skills/conventions-publish/scripts/check.mjs';
import {
  inspectArchive,
  inspectMetadata,
  readArchive,
} from '../../.agents/skills/conventions-publish/scripts/candidate.mjs';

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
    engines: { node: '^22.0.0' },
  };
  inspectMetadata(pkg);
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
  const windowsBinMode = entries.map((entry) =>
    entry.name === 'package/dist/cli.js' ? { ...entry, mode: 0o644 } : entry,
  );
  assert.equal(
    inspectArchive(tar(windowsBinMode), pkg, prepared).version,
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

test('only an annotated matching tag on the intended repository and commit can publish', () => {
  const pkg = { name: '@devel-solid/conventions', version: '1.0.0' };
  const env = {
    GITHUB_REPOSITORY: 'devel-solid/conventions',
    GITHUB_EVENT_NAME: 'push',
    GITHUB_REF_TYPE: 'tag',
    GITHUB_SHA: 'commit',
    RELEASE_TAG: 'conventions-v1.0.0',
  };
  const integrity = 'sha512-' + 'a'.repeat(86) + '==';
  const responses = {
    'cat-file': 'tag',
    'rev-parse': 'commit',
    'for-each-ref': 'Release\nIntegrity: ' + integrity + '\n',
  };
  const git = ([command]) => responses[command];
  assert.deepEqual(verifyTag(pkg, env, git), {
    version: pkg.version,
    integrity,
  });
  for (const field of Object.keys(env))
    assert.throws(() => verifyTag(pkg, { ...env, [field]: 'other' }, git));
  for (const override of [
    { 'cat-file': 'commit' },
    { 'for-each-ref': 'Integrity: bad' },
    { 'for-each-ref': responses['for-each-ref'].repeat(2) },
  ])
    assert.throws(() =>
      verifyTag(
        pkg,
        env,
        ([command]) => ({ ...responses, ...override })[command],
      ),
    );
});
