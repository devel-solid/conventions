import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { memory } from '../helpers/memory.mjs';
import { PRODUCT_SKILLS } from '../../helpers/product.mjs';
import { validateConvention } from '../../commands/validate.mjs';
import { isGenerated, INDEX_HEADER } from '../../commands/sync.mjs';
import {
  run,
  blocked,
  preview,
  check,
  validationModes,
  assertFiles,
  convention,
  resources,
  skill,
  bytes,
} from '../helpers/operations.mjs';
import { readPackageResources } from '../../commands/install.mjs';
import { execute } from '../../helpers/runtime.mjs';

const allModes = [
  ['install', preview],
  ['validate'],
  ['sync', preview],
  ['install'],
  ['sync'],
  ['sync', check],
];
const optimize = '.agents/skills/conventions-optimize';
const packageManifest = JSON.stringify({
  name: '@devel-solid/conventions',
  bin: { conventions: 'dist/cli.js' },
});

async function refresh(fs, protectedFiles = {}) {
  const { changes } = await run(fs, 'install', preview);
  const actual = await run(fs, 'install');
  assert.deepEqual(
    actual.changes.map((c) => ({ ...c, status: 'pending' })),
    changes,
  );
  assert.deepEqual((await run(fs, 'install')).changes, []);
  assertFiles(fs, protectedFiles);
  return changes;
}
test('legacy scalar triggers explain conversion and leave authored input unchanged', async () => {
  const path = 'conventions/rules/testing/testing.md';
  const source = '---\ntrigger: Read when testing.\n---\n# Testing\n';
  const state = memory({ [path]: source });
  for (const [cmd, opt] of validationModes) {
    const error = await blocked(state, cmd, 'SOURCE_TRIGGER', opt);
    assert.match(error.message, /Convert.*YAML list[\s\S]*trigger:\n  - /);
    assert.equal(state.text(path), source);
  }
});
test('Unix paths preserve literal components during discovery and rendering', async () => {
  const paths = ['reports:daily', 'releases.', 'a\\b'].map(
    (dir, i) => `conventions/rules/${dir}/testing-${i}.md`,
  );
  const state = memory(
    Object.fromEntries(
      paths.map((path, i) => [path, convention(`Testing ${i}`)]),
    ),
  );
  await run(state);
  const index = state.text('AGENTS.md');
  for (const path of paths) assert.ok(index.includes(path), path);
});

function bundledSkills(nlink = 1) {
  const source = memory();
  for (const [file, content] of Object.entries(resources.conventions))
    source.put('conventions/' + file, content, { nlink });
  for (const [id, files] of Object.entries(resources.skills))
    for (const [path, content] of Object.entries(files))
      source.put(`skills/${id}/${path}`, content, { nlink });
  return source;
}
function installFrom(source, project, dryRun) {
  return execute(
    'install',
    { repoRoot: project.root, dryRun },
    {
      io: project.io,
      get resources() {
        return readPackageResources(source.io, source.root);
      },
    },
  );
}
test('bundled assets produce identical previews for copies and hard links', async () => {
  const copies = bundledSkills();
  const linked = bundledSkills(2);
  const project = memory();
  assert.deepEqual(readPackageResources(linked.io, linked.root), resources);
  const preview = await installFrom(copies, project, true);
  assert.equal(preview.exitCode, 0);
  assert.ok(preview.result.changes.length);
  assert.deepEqual(await installFrom(linked, project, true), preview);
  assert.deepEqual(project.writes, []);
  assert.deepEqual(copies.writes, []);
  assert.deepEqual(linked.writes, []);
});

test('hard-linked package files install independently and only once', async () => {
  const source = bundledSkills(2);
  const project = memory();
  const installed = await installFrom(source, project, false);
  assert.equal(installed.exitCode, 0);
  for (const [file, content] of Object.entries(resources.conventions)) {
    const target = join(project.root, 'conventions/rules/conventions', file);
    assert.deepEqual(project.io.read(target), content);
    assert.equal(project.io.info(target).nlink, 1);
  }
  for (const [id, files] of Object.entries(resources.skills))
    for (const [path, content] of Object.entries(files)) {
      const target = join(project.root, '.agents/skills', id, path);
      assert.deepEqual(project.io.read(target), content);
      assert.equal(project.io.info(target).nlink, 1);
    }
  project.writes.length = 0;
  const repeat = await installFrom(source, project, false);
  assert.equal(repeat.exitCode, 0);
  assert.deepEqual(repeat.result.changes, []);
  assert.deepEqual(project.writes, []);
  assert.deepEqual(source.writes, []);
  assert.deepEqual(readPackageResources(source.io, source.root), resources);
});
async function assertInstallBlocked(source, project, code, path) {
  for (const dryRun of [true, false]) {
    const { result, exitCode } = await installFrom(source, project, dryRun);
    assert.equal(exitCode, code === 'PACKAGE_RESOURCE' ? 3 : 2);
    assert.equal(result.diagnostics[0].code, code);
    assert.equal(result.diagnostics[0].path, path);
    assert.deepEqual(result.changes, []);
    assert.deepEqual(project.writes, []);
    assert.deepEqual(source.writes, []);
  }
}
test('bundled assets reject unsafe ancestors, links and special files', async () => {
  for (const [path, kind] of [
    ['skills', 'link'],
    ['conventions/conventions-cli.md', 'link'],
    ['conventions/conventions-cli.md', 'other'],
    ['skills/conventions-build/scripts/lib', 'link'],
    ['skills/conventions-write/SKILL.md', 'link'],
    ['skills/conventions-write/SKILL.md', 'other'],
  ]) {
    const source = bundledSkills(2);
    source.put(path, '', { kind });
    await assertInstallBlocked(source, memory(), 'PATH_UNSAFE', path);
  }
});
test('bundled skills reject portable aliases and incomplete support', async () => {
  const source = bundledSkills(2);
  const alias = 'skills/conventions-write/skill.md';
  source.put(alias, 'alias');
  await assertInstallBlocked(
    source,
    memory(),
    'PATH_ALIAS',
    'skills/conventions-write/SKILL.md',
  );

  const incomplete = bundledSkills(2);
  const missing = 'skills/conventions-build/scripts/lib/index.mjs';
  incomplete.nodes.delete(join(incomplete.root, missing));
  await assertInstallBlocked(
    incomplete,
    memory(),
    'PACKAGE_RESOURCE',
    `.agents/${missing}`,
  );
});

test('installation rejects bundled test fixtures before writing', async () => {
  const source = bundledSkills(2);
  const file = 'skills/conventions-build/scripts/tests/fixture.mjs';
  source.put(file, 'fixture');
  await assertInstallBlocked(
    source,
    memory(),
    'PACKAGE_RESOURCE',
    '.agents/' + file,
  );
});

test('a hard-linked project file blocks repairs to other managed skills', async () => {
  const source = bundledSkills(2);
  const project = memory();
  assert.equal((await installFrom(source, project, false)).exitCode, 0);
  const drift = '.agents/skills/conventions-write/references/note.md';
  const shared = '.agents/skills/conventions-build/scripts/lib/index.mjs';
  project.put(drift, 'pending repair');
  project.nodes.get(join(project.root, shared)).nlink = 2;
  project.writes.length = 0;
  await assertInstallBlocked(source, project, 'PATH_UNSAFE', shared);
  assert.equal(project.text(drift), 'pending repair');
});

test('install previews creation and removes managed 2.1.0 tests while preserving authored files', async () => {
  const fs = memory();
  const changes = await refresh(fs);
  assert.ok(
    changes.some(
      (c) => c.path === 'conventions/rules' && c.action === 'create',
    ),
  );
  const authored = {
    'conventions/rules/testing/custom.md': '# Draft without metadata.',
    '.agents/skills/unrelated/SKILL.md': '# Authored draft.',
    '.agents/skills/unrelated/scripts/tests/own.test.mjs': 'local',
    'src/templates/skills/conventions-build/SKILL.md': 'source',
    'src/tests/skills/conventions-build/build-agents.test.mjs': 'test',
    'AGENTS.md': '# Handwritten instructions.',
    '.git/HEAD': 'ref: refs/heads/main\n',
  };
  for (const [path, source] of Object.entries(authored)) fs.put(path, source);
  const obsolete = [
    'build/unwanted.txt',
    'build/scripts/tests/build-agents.test.mjs',
    'write/scripts/tests/examples.test.mjs',
    'write/references/cases/old/corrected/example.md',
    'optimize/scripts/tests/examples.test.mjs',
    'optimize/scripts/tests/memory.mjs',
    'optimize/scripts/tests/review-filter.test.mjs',
  ].map((p) => '.agents/skills/conventions-' + p);
  for (const path of obsolete) fs.put(path, 'obsolete');
  const empty = join(
    fs.root,
    '.agents/skills/conventions-write/references/cases/old/empty',
  );
  fs.io.mkdir(empty);
  const { names } = fs.io;
  let visits = 0;
  fs.io.names = (path) => {
    if (path === empty) visits++;
    return names(path);
  };
  await run(fs, 'install', preview);
  assert.equal(visits, 1);
  fs.io.names = names;
  const removed = await refresh(fs, authored);
  assert.ok(!fs.nodes.has(empty));
  for (const path of obsolete) {
    assert.ok(
      removed.some((c) => c.path === path && c.action === 'delete'),
      path,
    );
    assert.equal(fs.nodes.has(join(fs.root, path)), false);
  }
});
test('repeated operations preserve authored convention bytes including BOM, line endings and whitespace', async () => {
  const path = 'conventions/rules/team/regras-gerais.md';
  const authored = bytes(
    '\ufeff---\r\ntrigger:\r\n  - "Leia ao revisar."\r\n---\r\n\r\n# Regras gerais\r\n\r\n日本語の本文。  \r\n\r\n',
  );
  const fs = memory({
    [path]: authored,
    '.agents/skills/conventions-build/SKILL.md':
      resources.skills['conventions-build']['SKILL.md'],
  });
  for (let repeat = 0; repeat < 2; repeat++) {
    for (const [command, options] of allModes) {
      const before = fs.writes.length;
      const { changes } = await run(fs, command, options);
      assert.ok(changes.every((c) => c.path !== path));
      assertFiles(fs, { [path]: authored });
      assert.ok(
        fs.writes
          .slice(before)
          .every(([, p]) => !p.startsWith(join(fs.root, 'conventions/rules'))),
      );
    }
  }
  assert.equal(
    fs.text('AGENTS.md'),
    `${INDEX_HEADER}\n### Regras gerais\n\nFile: \`conventions/rules/team/regras-gerais.md\`\n\n- Leia ao revisar.\n`,
  );
});

test('unrelated authored files are never read or changed', async () => {
  const files = {
    'project.yml': 'invalid: [yaml\n',
    '.conventions/testing.md': '# Ignored outside the rules root.',
    'notes/testing.md': '# Authored text outside convention discovery.\n',
    'docs/testing.md': '# Unrelated instructions.\n',
  };
  const fs = memory({
    ...files,
    'conventions/rules/testing/testing.md': convention(),
  });
  const originalRead = fs.io.read;
  fs.io.read = (path) => {
    for (const file of Object.keys(files))
      assert.notEqual(path, join(fs.root, file));
    return originalRead(path);
  };
  for (const [command, options] of [
    ['install', preview],
    ['validate', {}],
    ['sync', check],
    ['install', {}],
    ['sync', {}],
  ]) {
    const { changes } = await run(fs, command, options, options.check ? 1 : 0);
    assert.ok(changes.every(({ path }) => !Object.hasOwn(files, path)));
  }
  fs.io.read = originalRead;
  assertFiles(fs, files);
  assert.match(fs.text('AGENTS.md'), /Testing/);
});

test('installation, validation and sync leave foreign skills opaque', async () => {
  const base = '.agents/skills/third-party';
  const fs = memory({
    [base + '/SKILL.md']: '---\nunknown: true\n---\n',
    [base + '/private']: 'unreadable',
    'conventions/rules/testing/testing.md': convention(),
  });
  const accesses = [];
  for (const method of ['info', 'names', 'read']) {
    const original = fs.io[method];
    fs.io[method] = (path) => {
      if (path.startsWith(join(fs.root, base))) {
        accesses.push(path);
        throw new Error('foreign access');
      }
      return original(path);
    };
  }

  for (const [command, options] of allModes) await run(fs, command, options);
  fs.put(
    'conventions/rules/testing/testing.md',
    convention() + '[private](../../../.agents/skills/third-party/private)',
  );
  await blocked(fs, 'validate', 'RESOURCE_LINK');
  assert.deepEqual(accesses, []);
  assert.ok(
    fs.writes.every(([, path]) => !path.startsWith(join(fs.root, base))),
  );
});

test('sync detects an index changed immediately after replacement', async () => {
  const fs = memory({ 'conventions/rules/testing/testing.md': convention() });
  const rename = fs.io.rename;
  fs.io.rename = (from, to) => {
    rename(from, to);
    fs.put('AGENTS.md', 'concurrent edit');
  };
  const response = await run(fs, 'sync', {}, 3);
  assert.equal(response.diagnostics[0].code, 'INDEX_CHANGED');
  assert.equal(response.changes[0].status, 'completed');
  assert.equal(fs.text('AGENTS.md'), 'concurrent edit');
});

test('generation preserves a non-Latin title, trigger, file path and body', async () => {
  const title = '\u958b\u767a\u898f\u7d04';
  const trigger = '\u958b\u767a\u6642\u306b\u8aad\u3080\u3002';
  const body = `\n# ${title}\n\n\u898f\u7d04\u3092\u5b88\u308b\u3002\n`;
  const source = `---\ntrigger:\n  - ${trigger}\n---\n${body}`;
  const path = `conventions/rules/testing/${title}.md`;
  const fs = memory({ [path]: source });
  await run(fs);
  assert.equal(fs.text(path), source);
  assert.equal(
    fs.text('AGENTS.md'),
    `${INDEX_HEADER}\n### ${title}\n\nFile: \`${path}\`\n\n- ${trigger}\n`,
  );
  assert.equal((await run(fs)).changes.length, 0);
});

test('first sync generates an empty index and sync indexes a first authored convention', async () => {
  const fs = memory();
  await run(fs);
  assert.equal(fs.text('AGENTS.md'), INDEX_HEADER);
  fs.put('conventions/rules/testing/testing.md', convention());
  await run(fs, 'sync');
  assert.match(fs.text('AGENTS.md'), /Testing/);
});

test('private validate/check are offline, write-free, and do not need unrelated operational skills', async () => {
  const fs = memory();
  await run(fs, 'validate');
  await run(fs, 'sync', check, 1);
  await run(fs, 'sync');
  await run(fs, 'sync', check);
  assert.equal(
    fs.nodes.has(join(fs.root, '.agents/skills/conventions-write/SKILL.md')),
    false,
  );
});

test('skill discovery preserves regular metadata across install and private generation', async () => {
  const metadata = {
    '.agents/skills/.tool-target': bytes('codex\n'),
    '.agents/skills/tool-metadata.bin': new Uint8Array([0, 255, 13, 10]),
  };
  const fs = memory({
    ...metadata,
    '.agents/skills/review/SKILL.md': skill('review'),
    '.agents/skills/check/SKILL.md': skill('check'),
  });

  for (const [cmd, opt] of [
    ['install', preview],
    ['validate'],
    ['sync', preview],
    ['sync', check],
  ]) {
    const { changes } = await run(fs, cmd, opt, opt === check ? 1 : 0);
    assert.ok(changes.every(({ path }) => !Object.hasOwn(metadata, path)));
  }
  await run(fs);
  fs.put('conventions/rules/testing/testing.md', convention());
  await run(fs, 'sync', preview);
  await run(fs, 'sync', check, 1);
  await run(fs);
  await run(fs, 'sync', check);
  assertFiles(fs, {
    ...metadata,
    '.agents/skills/review/SKILL.md': skill('review'),
  });
});
test('regular files cannot occupy packaged skill directories', async () => {
  for (const id of PRODUCT_SKILLS) {
    const path = `.agents/skills/${id}`;
    const fs = memory({ [path]: 'Protected authored file.\n' });

    for (const mode of [preview, {}]) {
      await blocked(fs, 'install', 'PATH_TYPE', mode);
      assert.equal(fs.text(path), 'Protected authored file.\n');
    }
  }
});
test('manual root AGENTS blocks only sync while invalid authored input also blocks validation', async () => {
  for (const files of [
    { 'AGENTS.md': '# Handwritten\n' },
    {
      'conventions/rules/testing/testing.md': convention().replace(
        'trigger:',
        'unknown: true\ntrigger:',
      ),
    },
  ]) {
    const fs = memory(files);

    for (const [cmd, opt] of [['validate'], ['sync'], ['sync', check]]) {
      await run(fs, cmd, opt, cmd === 'validate' && files['AGENTS.md'] ? 0 : 2);
      assertFiles(fs, files);
    }
  }
});
test('nested convention body links resolve at their final path and trigger links resolve in AGENTS', async () => {
  const path = 'conventions/rules/team/testing.md';
  const ownBody = '[Own](#testing) [Project](../../../README.md)\n';
  const fs = memory({ [path]: convention() + ownBody });
  await run(fs);
  assert.equal(fs.text(path), convention() + ownBody);
  for (const text of [
    convention() + '[Other](../testing/other.md)\n',
    convention(
      'Testing',
      '"[Other](conventions/rules/testing/other.md) before testing."',
    ),
  ]) {
    const rejected = memory({
      [path]: text,
      'conventions/rules/testing/other.md': convention('Other'),
    });
    await blocked(rejected, 'sync', 'RESOURCE_LINK');
    assert.equal(rejected.text(path), text);
  }
});
test('the public source package installs skills and synchronizes its own authored conventions', async () => {
  const authored = convention().replaceAll('\n', '\r\n');
  const files = {
    'package.json': packageManifest,
    'conventions/rules/testing/testing.md': authored,
    '.agents/skills/conventions-publish/SKILL.md': skill('conventions-publish'),
  };
  const fs = memory(files);
  await run(fs, 'validate');
  await run(fs, 'install');
  await run(fs);
  await run(fs, 'sync', check);
  assert.equal((await run(fs)).changes.length, 0);
  assertFiles(fs, files);
  fs.put(
    'conventions/rules/testing/testing.md',
    convention('Testing', 'Read when checking changes.'),
  );
  await run(fs, 'sync');
  assert.match(fs.text('AGENTS.md'), /Read when checking changes/);
});

test('installed package targets and descendants are protected before mutation', async () => {
  for (const location of [
    'node_modules/@devel-solid/conventions',
    'node_modules/conventions',
  ]) {
    const fs = memory({ [`${location}/package.json`]: packageManifest });
    fs.put(`${location}/nested/project.txt`, 'Preserved');
    for (const target of [location, `${location}/nested`])
      for (const command of ['install', 'sync', 'validate']) {
        await blocked(fs, command, 'PACKAGE_TARGET', {
          repoRoot: join(fs.root, target),
        });
      }
    await run(fs);
    assert.equal(fs.text(`${location}/nested/project.txt`), 'Preserved');
  }
});

test('safe path preflight rejects symlinks, hardlinks, and portable aliases before mutation', async () => {
  for (const overrides of [{ kind: 'link' }, { nlink: 2 }]) {
    const fs = memory();
    fs.put('conventions/rules/testing/testing.md', convention(), overrides);
    await blocked(fs, 'sync');
  }
  const fs = memory({
    'Conventions/rules/testing/testing.md': convention(),
  });
  await blocked(fs, 'sync');
  const collision = memory({
    'conventions/rules/team/testing.md': convention(),
    'conventions/rules/TEAM/other.md': convention('Other'),
  });
  await blocked(collision, 'sync', 'PATH_ALIAS');
});
test('partial file failure report completed/pending effects and retry converges', async () => {
  const path = 'conventions/rules/testing/testing.md';
  const authored = bytes(convention().replaceAll('\n', '\r\n'));
  const fs = memory({ [path]: authored }),
    original = fs.io.rename;
  let count = 0;
  fs.io.rename = (...args) => {
    if (++count === 3) throw new Error('unit failure');
    original(...args);
  };
  const failed = await run(fs, 'install', {}, 3);
  assert.ok(failed.changes.some((c) => c.status === 'completed'));
  assert.ok(failed.changes.some((c) => c.status === 'pending'));
  assert.deepEqual(fs.io.read(join(fs.root, path)), authored);
  fs.io.rename = original;
  await run(fs, 'install');
  assert.equal((await run(fs, 'install')).changes.length, 0);
  assert.deepEqual(fs.io.read(join(fs.root, path)), authored);
});

test('authored edits and deletions update only the index and are never recreated', async () => {
  const path = 'conventions/rules/nested/testing.md';
  const fs = memory({ [path]: convention() });
  await run(fs);
  const edited = bytes(
    convention('Testing', 'Read before changing tests.') +
      '\nAuthor keeps  trailing spaces.  \n',
  );
  fs.put(path, edited);
  let before = fs.writes.length;
  await run(fs, 'validate');
  await run(fs, 'sync', check, 1);
  assert.equal(fs.writes.length, before);
  await run(fs, 'sync');
  assert.match(fs.text('AGENTS.md'), /Read before changing tests/);
  assert.deepEqual(fs.io.read(join(fs.root, path)), edited);
  fs.nodes.delete(join(fs.root, path));
  before = fs.writes.length;
  await run(fs, 'sync', check, 1);
  assert.equal(fs.writes.length, before);
  await run(fs);
  assert.equal(fs.text('AGENTS.md'), INDEX_HEADER);
  assert.equal(fs.nodes.has(join(fs.root, path)), false);
  assert.equal((await run(fs, 'sync')).changes.length, 0);
  assert.equal((await run(fs)).changes.length, 0);
});

test('install replaces proven managed file and directory topologies without adopting unrelated paths', async () => {
  const fs = memory();
  await run(fs, 'install');
  const id = 'conventions-build',
    base = `.agents/skills/${id}`;
  fs.put(`${base}/support/item.mjs`, 'obsolete support');

  for (const [path, text] of [
    ['support', 'one regular file'],
    ['support/item.mjs', 'nested again'],
  ]) {
    const skills = structuredClone(resources.skills);
    skills[id][path] = bytes(text);
    await run(fs, 'install', {}, 0, { ...resources, skills });
    assert.equal(fs.text(base + '/' + path), text);
  }
  fs.put('.agents/skills/unrelated/support', 'authored');
  await run(fs, 'install');
  assert.equal(fs.text('.agents/skills/unrelated/support'), 'authored');
});
test('root ownership requires exact structural generatedBy frontmatter', async () => {
  for (const root of [
    '# Handwritten\n',
    '---\ngeneratedBy: "@devel-solid/agentscli"\n---\n# AGENTS.md\n',
    '---\ngeneratedBy: another-generator\n---\n# Other output\n',
    '---\ngeneratedBy: ["@devel-solid/conventions"]\n---\n',
    '---\ngeneratedBy: "@devel-solid/conventions"\ngeneratedBy: "@devel-solid/conventions"\n---\n',
    '---\ngeneratedBy: "@devel-solid/conventions"\nextra: true\n---\n',
    '---\ngeneratedBy: &source "@devel-solid/conventions"\nother: *source\n---\n',
    '---\ngeneratedBy: !!str "@devel-solid/conventions"\n---\n',
    '---\ngeneratedBy: "@devel-solid/conventions"\n',
    new Uint8Array([0xff]),
  ]) {
    assert.equal(
      isGenerated(typeof root === 'string' ? bytes(root) : root),
      false,
    );
    const fs = memory({ 'AGENTS.md': root });

    for (const mode of [{}, preview, check])
      await blocked(fs, 'sync', 'DOCUMENT_CONFLICT', mode);
  }
  const owned =
    "---\r\ngeneratedBy: '@devel-solid/conventions'\r\n---\r\nChanged body.\r\n";
  assert.equal(isGenerated(bytes(owned)), true);
  const fs = memory({ 'AGENTS.md': owned });
  await run(fs);
  assert.equal(fs.text('AGENTS.md'), INDEX_HEADER);
});

async function rejectTriggers(code, triggers) {
  for (const trigger of triggers) {
    const text = convention('Testing', JSON.stringify(trigger)).replace(
      'trigger:\n',
      'trigger:\n  - Read when testing.\n',
    );
    await blocked(
      memory({ 'conventions/rules/testing/testing.md': text }),
      'sync',
      code,
    );
  }
}
test('comment-bearing discovery triggers are rejected before any planned writes', async () => {
  await rejectTriggers('SOURCE_TRIGGER', [
    'consultar <!-- hidden --> ao testar.',
    '> <!-- hidden -->',
    'texto\n<!-- hidden -->',
  ]);
  validateConvention(
    convention('Testing', "'consultar o literal `<!-- comment -->`.'"),
    'testing.md',
  );
});

test('normalized discovery triggers retain cross-resource link validation', async () => {
  await rejectTriggers('RESOURCE_LINK', [
    '> [Other](conventions/rules/testing/other.md)',
    '[Other](.agents/skills/review/SKILL.md)\nwhen editing tests.',
    '<div><a href="conventions/rules/testing/other.md">Other</a></div>',
  ]);
});
test('installation repairs missing skill resources and ensures the convention directory', async () => {
  const base = `.agents/skills/${PRODUCT_SKILLS[0]}`;
  const state = memory({
    [`${base}/SKILL.md`]: resources.skills[PRODUCT_SKILLS[0]]['SKILL.md'],
    'AGENTS.md': '# Authored root',
  });

  const changes = await refresh(state);
  assert.ok(changes.some((c) => c.path.endsWith('scripts/build-agents.mjs')));
  assert.equal(state.text('AGENTS.md'), '# Authored root');
  await run(state, 'install');
  assert.equal(
    state.io.info(join(state.root, 'conventions/rules')).kind,
    'directory',
  );
});
test('recognized installation can recover a sibling without an entry, but ambiguous entries remain protected', async () => {
  const [id, other] = PRODUCT_SKILLS;
  const base = `.agents/skills/${id}`;
  const sibling = `.agents/skills/${other}`;
  const fs = memory({
    [`${base}/SKILL.md`]: resources.skills[id]['SKILL.md'],
    [`${sibling}/obsolete.mjs`]: 'partial support',
  });
  await run(fs, 'install');
  assert.equal(fs.nodes.has(join(fs.root, `${sibling}/obsolete.mjs`)), false);
  for (const entry of [
    '# Authored local procedure',
    '---\nname: other\nmetadata: {generatedBy: "@devel-solid/conventions", generatorVersion: "0.6.0"}\n---\n',
    '---\nname: conventions-build\nmetadata: {generatedBy: "@devel-solid/conventions", generatorVersion: invalid}\n---\n',
  ]) {
    const fs = memory({
      [`${base}/SKILL.md`]: resources.skills[id]['SKILL.md'],
      [`${sibling}/SKILL.md`]: entry,
    });

    await blocked(fs, 'install', 'SKILL_CONFLICT');
    assert.equal(fs.text(sibling + '/SKILL.md'), entry);
  }
  await blocked(
    memory({ [base + '/notes.txt']: 'unproven content' }),
    'install',
    'SKILL_CONFLICT',
  );
});

async function restoreOptimize(fs, authored) {
  const changes = await refresh(fs, authored);
  assert.ok(changes.some((c) => c.path === optimize + '/SKILL.md'));
  for (const [path, value] of Object.entries(
    resources.skills['conventions-optimize'],
  ))
    assert.deepEqual(fs.io.read(join(fs.root, optimize, path)), value);
  return changes;
}
test('install restores a missing refactoring skill without changing authored inputs', async () => {
  const authored = convention(
    'Fixture independence',
    'Read when changing fixtures.',
  );
  const files = {
    'conventions/rules/testing/fixture-independence.md': authored,
    'AGENTS.md': '# Handwritten instructions\r\nKeep this exact content.\r\n',
    '.agents/skills/custom/SKILL.md': '# Unrelated authored skill',
  };
  const fs = memory(files);
  for (const id of ['conventions-write', 'conventions-build'])
    for (const [path, content] of Object.entries(resources.skills[id]))
      fs.put(`.agents/skills/${id}/${path}`, content);

  const changes = await restoreOptimize(fs, files);
  assert.ok(
    changes.some(
      (c) => c.path === optimize + '/references/refactoring-examples.md',
    ),
  );
  assert.ok(changes.every((c) => c.path.startsWith(optimize + '/')));
});
test('install adds the optimization skill while preserving the former skill tree', async () => {
  const former = '.agents/skills/agentscli-optimize-conventions';
  const formerFiles = {
    [`${former}/SKILL.md`]: skill(
      'agentscli-optimize-conventions',
      'license: MIT\nmetadata:\n  generatedBy: "@devel-solid/agentscli"\n  generatorVersion: "0.8.3"\n',
    ),
    [`${former}/scripts/review-conventions.mjs`]: bytes(
      'export const oldReview = true;',
    ),
    [`${former}/references/local-note.md`]: bytes(
      'Preserve this local edit.\r\n',
    ),
  };
  const fs = memory({
    ...formerFiles,
    '.agents/skills/conventions-build/SKILL.md':
      resources.skills['conventions-build']['SKILL.md'],
  });

  const changes = await restoreOptimize(fs, formerFiles);
  assert.ok(changes.every((c) => !c.path.startsWith(former + '/')));
});
test('a foreign refactoring entrypoint blocks installation before any writes', async () => {
  const path = '.agents/skills/conventions-optimize/SKILL.md';
  const fs = memory({
    '.agents/skills/conventions-build/SKILL.md':
      resources.skills['conventions-build']['SKILL.md'],
    [path]: '# Locally authored refactoring procedure',
  });

  for (const mode of [preview, {}])
    await blocked(fs, 'install', 'SKILL_CONFLICT', mode);
  assert.equal(fs.text(path), '# Locally authored refactoring procedure');
});
test('index sync reflects an authored split while preserving both replacement documents', async () => {
  const old = 'conventions/rules/testing/testing.md';
  const fs = memory({ [old]: convention() });
  await run(fs);
  fs.nodes.delete(join(fs.root, old));
  const replacements = {
    'conventions/rules/testing/fixture-independence.md': convention(
      'Fixture independence',
      'Read when changing fixtures.',
    ),
    'conventions/rules/testing/fixed-test-clocks.md': convention(
      'Fixed test clocks',
      'Read when testing elapsed time.',
    ),
  };
  for (const [path, content] of Object.entries(replacements))
    fs.put(path, content);

  const { changes } = await run(fs, 'sync', preview);
  assert.deepEqual(
    changes.map((c) => c.path),
    ['AGENTS.md'],
  );
  await run(fs);
  assert.doesNotMatch(fs.text('AGENTS.md'), /### Testing\n/);
  assert.match(
    fs.text('AGENTS.md'),
    /### Fixture independence\n[\s\S]*- Read when changing fixtures\./,
  );
  assert.match(
    fs.text('AGENTS.md'),
    /### Fixed test clocks\n[\s\S]*- Read when testing elapsed time\./,
  );
  for (const [path, content] of Object.entries(replacements))
    assert.equal(fs.text(path), content);
  await run(fs, 'sync', check);
});

test('install adopts empty targets, diagnoses invalid authored content and preserves its bytes', async () => {
  const fs = memory();
  const base = `.agents/skills/${PRODUCT_SKILLS[0]}`;
  fs.put(`${base}/placeholder`, '');
  fs.nodes.delete(join(fs.root, `${base}/placeholder`));
  await run(fs, 'install');
  fs.put('conventions/rules/testing/draft.md', new Uint8Array([255]));
  fs.put('AGENTS.md', new Uint8Array([255]));
  fs.put('.agents/skills/local/SKILL.md', '# Draft');
  const read = fs.io.read;
  fs.io.read = (path) => {
    assert.ok(!path.startsWith(join(fs.root, '.agents/skills/local')));
    return read(path);
  };
  for (const options of [preview, {}]) {
    const result = await run(fs, 'install', options);
    assert.equal(result.health.exitCode, 2);
    assert.deepEqual(
      result.diagnostics.map((d) => d.code),
      ['SOURCE_UTF8', 'DOCUMENT_CONFLICT'],
    );
    assert.deepEqual(result.changes, []);
    assertFiles(fs, {
      'conventions/rules/testing/draft.md': new Uint8Array([255]),
      'AGENTS.md': new Uint8Array([255]),
    });
  }
});

test('install validates complete package resources before any directory or file writes', async () => {
  for (const id of PRODUCT_SKILLS) {
    for (const file of [
      null,
      ...Object.keys(resources.skills[id]).filter(
        (p) => p !== 'references/note.md',
      ),
    ]) {
      const fs = memory();
      const data = structuredClone(resources);
      if (!file) delete data.skills[id];
      else if (file === 'SKILL.md') data.skills[id][file] = skill(id);
      else if (file === 'scripts/lib/index.mjs')
        data.skills[id][file] = bytes('');
      else delete data.skills[id][file];
      await run(fs, 'install', {}, 3, data);
      assert.equal(fs.writes.length, 0);
    }
  }
});
test('public installation rejects unsafe skill targets before creating conventions or writing resources', async () => {
  for (const override of [{ kind: 'link' }, { nlink: 2 }, { kind: 'other' }]) {
    const id = PRODUCT_SKILLS[0];
    const fs = memory();
    fs.put(
      `.agents/skills/${id}/SKILL.md`,
      resources.skills[id]['SKILL.md'],
      override,
    );
    await blocked(fs, 'install', 'PATH_UNSAFE');
    assert.equal(fs.nodes.has(join(fs.root, 'conventions/rules')), false);
  }
});
