import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { memory } from './memory.mjs';
import {
  EngineError,
  PRODUCT_SKILLS,
  parseYaml,
} from '../../src/contracts.mjs';
import {
  validateConvention,
  validateConventionFilename,
  decode,
  parseMarkdown,
} from '../../src/markdown.mjs';
import { relativePath, uniquePaths } from '../../src/paths.mjs';
import { validateResources, validateSkill } from '../../src/content.mjs';
import { render, INDEX_HEADER } from '../../src/render.mjs';
import { isGenerated, readPackageResources } from '../../src/plan.mjs';
import { execute } from '../../src/runtime.mjs';
import { run } from '../../skills/conventions-build/scripts/build-agents.mjs';
export const bytes = (text) => new TextEncoder().encode(text);
export const convention = (
  title = 'Testing',
  trigger = 'Read before testing.',
) => `---\ntrigger:\n  - ${trigger}\n---\n\n# ${title}\n\nKeep useful rules.\n`;
export const skill = (name, extra = '') =>
  bytes(
    `---\nname: ${name}\ndescription: A useful skill.\n${extra}---\n\n# Procedure\n`,
  );
export const resources = {
  skills: Object.fromEntries(
    PRODUCT_SKILLS.map((id) => [
      id,
      {
        'SKILL.md': skill(
          id,
          'license: MIT\nmetadata:\n  generatedBy: \"@devel-solid/conventions\"\n  generatorVersion: \"0.6.0\"\n',
        ),
        'references/note.md': bytes('Own support.\n'),
        ...(id === 'conventions-build'
          ? {
              'scripts/build-agents.mjs': bytes('export const build = true;'),
              'scripts/THIRD-PARTY-NOTICES.txt': bytes('MIT'),
              'scripts/lib/index.mjs': bytes('export const engine = true;'),
            }
          : id === 'conventions-write'
            ? {
                'references/writing-examples.md': bytes('# Writing examples\n'),
              }
            : {
                'scripts/review-conventions.mjs': bytes(
                  'export const review = true;',
                ),
                'references/refactoring-examples.md': bytes(
                  '# Refactoring examples\n',
                ),
              }),
      },
    ]),
  ),
};
export const client = (files) => memory(files);
export const invoke = (fs, command = 'sync', options = {}) =>
  execute(command, { repoRoot: fs.root, ...options }, { io: fs.io, resources });

test('generic YAML rejects duplicate keys, aliases and explicit tags', () => {
  for (const text of [
    '[]',
    'a: 1\na: 2',
    'a: &a {b: 1}\nb: *a',
    'a: !!str text',
  ])
    assert.throws(() => parseYaml(text));
});
test('triggers require a nonempty list of nonempty texts and preserve item order', () => {
  const document = (trigger) =>
    `---\ntrigger: ${JSON.stringify(trigger)}\n---\n# Testing\n`;
  const triggers = [
    'Read when writing tests.',
    'Read when reviewing failures.',
  ];
  assert.deepEqual(
    validateConvention(document(triggers), 'testing.md').trigger,
    triggers,
  );
  assert.deepEqual(
    validateConvention(document([triggers[0]]), 'testing.md').trigger,
    [triggers[0]],
  );
  for (const trigger of [
    'Read when writing tests.',
    '',
    null,
    1,
    true,
    {},
    [],
    [''],
    ['  \r\n '],
    [triggers[0], null],
    [triggers[0], 1],
    [triggers[0], true],
    [triggers[0], {}],
    [triggers[0], ['Nested list.']],
  ])
    assert.throws(
      () => validateConvention(document(trigger), 'testing.md'),
      (error) => error.code === 'SOURCE_TRIGGER' && error.path === 'testing.md',
      JSON.stringify(trigger),
    );
});

test('legacy scalar triggers explain conversion and leave authored input unchanged', async () => {
  const path = '.conventions/testing.md';
  const source = '---\ntrigger: Read when testing.\n---\n# Testing\n';
  const state = client({ [path]: source });
  for (const [command, options] of [
    ['validate', {}],
    ['sync', {}],
    ['sync', { dryRun: true }],
    ['sync', { check: true }],
  ]) {
    const response = await invoke(state, command, options);
    assert.equal(response.exitCode, 2);
    assert.equal(response.result.diagnostics[0].code, 'SOURCE_TRIGGER');
    assert.match(
      response.result.diagnostics[0].message,
      /Convert.*YAML list[\s\S]*trigger:\n  - /,
    );
    assert.equal(state.writes.length, 0);
    assert.equal(state.text(path), source);
  }
});

test('Unix paths preserve literal components during discovery and rendering', async () => {
  const paths = ['reports:daily', 'releases.', 'a/b', 'a\\b'].map(
    (dir) => '.conventions/' + dir + '/testing.md',
  );
  const state = client(
    Object.fromEntries(paths.map((path) => [path, convention()])),
  );
  assert.equal((await invoke(state)).exitCode, 0);
  const index = state.text('AGENTS.md');
  for (const path of paths) assert.ok(index.includes(path), path);
});

test('relative paths reject escapes, control characters and aliases', () => {
  for (const path of [
    '',
    '/outside',
    '../escape',
    'a/../b',
    'a//b',
    './a',
    'a\nb',
    'a\0b',
  ])
    assert.throws(() => relativePath(path));
  for (const paths of [
    ['A.md', 'a.md'],
    ['a', 'a/b'],
    ['e\u0301.md', 'é.md'],
  ])
    assert.throws(() => uniquePaths(paths));
});
test('conventions require trigger and exactly one live H1; examples remain literal', () => {
  const text =
    convention() + '\n```md\n# Example\ntrigger: literal example\n```\n';
  assert.equal(validateConvention(text, 'testing.md').title, 'Testing');
  for (const text of [
    convention().replace('trigger:', 'unknown: true\ntrigger:'),
    convention().replace('Read before testing.', ''),
    convention() + '\n# Second\n',
    '# Testing\n',
  ])
    assert.throws(() => validateConvention(text, 'testing.md'));
  assert.throws(() => decode(new Uint8Array([0xff]), 'invalid'));
  const missing = '# Testing\n\nKeep useful rules.\n';
  assert.throws(
    () => validateConvention(missing, 'testing.md'),
    (error) =>
      error instanceof EngineError &&
      error.code === 'SOURCE_TRIGGER' &&
      /Expected leading YAML frontmatter/.test(error.message),
  );
  assert.deepEqual(
    validateConvention(
      `---\ntrigger:\n  - Current metadata.\n---\n${missing}`,
      'testing.md',
    ).trigger,
    ['Current metadata.'],
  );
});
test('convention filenames normalize Unicode titles without limiting their language', () => {
  for (const [title, basename] of [
    ['Regras \u00c1geis!', 'regras-ageis'],
    ['Regras A\u0301geis!', 'regras-ageis'],
    [
      '\u039a\u0391\u039d\u038c\u039d\u0395\u03a3 \uff11\uff12',
      '\u03ba\u03b1\u03bd\u03bf\u03bd\u03b5\u03c2-12',
    ],
    ['\u958b\u767a\u898f\u7d04', '\u958b\u767a\u898f\u7d04'],
    ['\ud55c\uae00 \uaddc\uce59', '\ud55c\uae00-\uaddc\uce59'],
  ]) {
    validateConventionFilename(title, `${basename}.md`);
    assert.throws(
      () => validateConventionFilename(title, 'different.md'),
      /Expected filename/,
    );
  }
  assert.throws(
    () => validateConventionFilename('!!!', 'empty.md'),
    /containing letters or numbers/,
  );
});

test('skill frontmatter validates required fields and keeps ordinary metadata and support', () => {
  const files = {
    'SKILL.md': skill('review', 'metadata:\n  owner: team\n'),
    'references/options.yml': bytes(
      'An ordinary support file, without a schema.\n',
    ),
  };
  const parsed = validateSkill(files, 'skills/review');
  assert.equal(parsed.name, 'review');
  assert.deepEqual(parsed.header.fields.metadata, { owner: 'team' });
  for (const files of [
    {},
    { 'SKILL.md': bytes('# Missing frontmatter\n') },
    { 'SKILL.md': bytes('---\nname: review\n---\n') },
    { 'SKILL.md': bytes('---\nname: review\ndescription: ""\n---\n') },
    { 'SKILL.md': bytes('---\nname: [review]\ndescription: Review.\n---\n') },
  ])
    assert.throws(() => validateSkill(files, 'skills/review'));
});

test('skill compatibility accepts 1 to 500 Unicode characters when present', () => {
  const validate = (value) =>
    validateSkill(
      {
        'SKILL.md': skill(
          'review',
          `compatibility: ${JSON.stringify(value)}\n`,
        ),
      },
      'skills/review',
    ).header.fields.compatibility;
  for (const value of ['x', 'Requires a CLI.', '𐐀'.repeat(500)])
    assert.equal(validate(value), value);
  for (const value of ['', '   ', 'x'.repeat(501), null, ['CLI']])
    assert.throws(() => validate(value), { code: 'SKILL_FRONTMATTER' });
});

test('standard skill frontmatter rejects extension keys and non-string optional fields', () => {
  for (const extra of [
    'unknown: true\n',
    'license: {name: MIT}\n',
    'allowed-tools: [Bash]\n',
    'metadata: {owner: [team]}\n',
    'metadata: []\n',
    'metadata: null\n',
  ])
    assert.throws(() =>
      validateSkill({ 'SKILL.md': skill('review', extra) }, 'skills/review'),
    );
});

test('supported links reject cross-resource references, HTML, encoded aliases, and skill command paths', () => {
  const base = {
    path: '.conventions/testing.md',
  };
  const other = {
    path: '.conventions/other.md',
    text: convention('Other'),
  };
  for (const link of [
    '[rule](other.md)',
    '[rule][x]\n\n[x]: other.md',
    '<a href="other.md">rule</a>',
    '![rule](%6fther.md)',
    '[skill](../../.agents/skills/review/SKILL.md)',
    '[directory](/.conventions/)',
    '[directory](https://example.org/team/.conventions)',
    '[directory](https://example.org/team/.conventions/team/)',
    '[skills](/.agents/skills)',
    '[skills](https://example.org/team/skills/)',
  ])
    assert.throws(
      () =>
        validateResources({
          conventions: [{ ...base, text: convention() + link }, other],
        }),
      /cross-resource/,
    );
  validateResources({
    conventions: [
      {
        ...base,
        text:
          convention() +
          '[own](#testing) [self](testing.md) [ordinary](../../README.md) [report](https://example.org/conventions-report)\n\n```md\n[example](other.md)\n```\n',
      },
      other,
    ],
  });
  const file = { 'SKILL.md': skill('review') };
  file['SKILL.md'] = bytes(
    Buffer.from(file['SKILL.md']).toString() +
      'node .agents/skills/other/scripts/run.mjs\n',
  );
  assert.throws(
    () =>
      validateResources({
        skills: [
          {
            id: 'review',
            source: 'local',
            path: '.agents/skills/review',
            files: file,
          },
        ],
      }),
    /cross-resource/,
  );
  const own = {
    'SKILL.md': bytes(
      Buffer.from(skill('review')).toString() +
        '[own](.) [support](references/note.md) [directory](references/) [report](https://example.org/conventions-report)\n',
    ),
    'references/note.md': bytes('Own rule.'),
  };
  validateResources({
    skills: [
      {
        id: 'review',
        source: 'local',
        path: '.agents/skills/review',
        files: own,
      },
    ],
  });
});
function bundledSkills(nlink = 1) {
  const source = memory();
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
test('bundled skills produce identical previews for copies and hard links', async () => {
  const copies = bundledSkills();
  const linked = bundledSkills(2);
  const project = client();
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
  const project = client();
  const installed = await installFrom(source, project, false);
  assert.equal(installed.exitCode, 0);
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
test('bundled skills reject unsafe ancestors, links and special files', async () => {
  for (const [path, kind] of [
    ['skills', 'link'],
    ['skills/conventions-build/scripts/lib', 'link'],
    ['skills/conventions-write/SKILL.md', 'link'],
    ['skills/conventions-write/SKILL.md', 'other'],
  ]) {
    const source = bundledSkills(2);
    source.put(path, '', { kind });
    await assertInstallBlocked(
      source,
      client(),
      'PATH_UNSAFE',
      path === 'skills' ? 'skills/conventions-write' : path,
    );
  }
});
test('bundled skills reject portable aliases and incomplete support', async () => {
  const source = bundledSkills(2);
  const alias = 'skills/conventions-write/skill.md';
  source.put(alias, 'alias');
  await assertInstallBlocked(
    source,
    client(),
    'PATH_ALIAS',
    'skills/conventions-write/SKILL.md',
  );

  const incomplete = bundledSkills(2);
  const missing = 'skills/conventions-build/scripts/lib/index.mjs';
  incomplete.nodes.delete(join(incomplete.root, missing));
  await assertInstallBlocked(
    incomplete,
    client(),
    'PACKAGE_RESOURCE',
    `.agents/${missing}`,
  );
});

test('a hard-linked project file blocks repairs to other managed skills', async () => {
  const source = bundledSkills(2);
  const project = client();
  assert.equal((await installFrom(source, project, false)).exitCode, 0);
  const drift = '.agents/skills/conventions-write/references/note.md';
  const shared = '.agents/skills/conventions-build/scripts/lib/index.mjs';
  project.put(drift, 'pending repair');
  project.nodes.get(join(project.root, shared)).nlink = 2;
  project.writes.length = 0;
  await assertInstallBlocked(source, project, 'PATH_UNSAFE', shared);
  assert.equal(project.text(drift), 'pending repair');
});

test('install previews directory creation and skill replacement while preserving authored state', async () => {
  const fs = memory();
  const preview = await invoke(fs, 'install', { dryRun: true });
  assert.equal(preview.exitCode, 0);
  assert.equal(fs.writes.length, 0);
  assert.ok(
    preview.result.changes.some(
      (c) => c.path === '.conventions' && c.action === 'create',
    ),
  );
  const installed = await invoke(fs, 'install');
  assert.equal(installed.exitCode, 0);
  assert.deepEqual(
    installed.result.changes.map((c) => ({ ...c, status: 'pending' })),
    preview.result.changes,
  );
  assert.equal((await invoke(fs, 'install')).result.changes.length, 0);
  fs.put('.conventions/custom.md', '# Draft without metadata.');
  fs.put('.agents/skills/conventions-build/unwanted.txt', 'obsolete');
  fs.put('.agents/skills/unrelated/SKILL.md', '# Authored draft.');
  fs.put('AGENTS.md', '# Handwritten instructions.');
  assert.equal((await invoke(fs, 'install')).exitCode, 0);
  assert.equal(fs.text('AGENTS.md'), '# Handwritten instructions.');
  assert.equal(fs.text('.conventions/custom.md'), '# Draft without metadata.');
  assert.equal(
    fs.nodes.has(
      join(fs.root, '.agents/skills/conventions-build/unwanted.txt'),
    ),
    false,
  );
  assert.equal(
    fs.text('.agents/skills/unrelated/SKILL.md'),
    '# Authored draft.',
  );
});

test('repeated operations preserve authored convention bytes including BOM, line endings and whitespace', async () => {
  const path = '.conventions/team/regras-gerais.md';
  const authored = bytes(
    '\ufeff---\r\ntrigger:\r\n  - "Leia ao revisar."\r\n---\r\n\r\n# Regras gerais\r\n\r\n日本語の本文。  \r\n\r\n',
  );
  const fs = client({ [path]: authored });
  for (let repeat = 0; repeat < 2; repeat++) {
    for (const [command, options] of [
      ['install', { dryRun: true }],
      ['validate', {}],
      ['sync', { dryRun: true }],
      ['install', {}],
      ['sync', {}],
      ['sync', { check: true }],
    ]) {
      const before = fs.writes.length;
      const response = await invoke(fs, command, options);
      assert.equal(response.exitCode, 0, JSON.stringify(response.result));
      assert.ok(
        response.result.changes.every(({ path: target }) => target !== path),
      );
      assert.deepEqual(fs.io.read(join(fs.root, path)), authored);
      assert.ok(
        fs.writes
          .slice(before)
          .every(
            ([, target]) => !target.startsWith(join(fs.root, '.conventions')),
          ),
      );
      if (options.dryRun || options.check || command === 'validate')
        assert.equal(fs.writes.length, before);
    }
  }
  assert.equal(
    fs.text('AGENTS.md'),
    `${INDEX_HEADER}\n### Regras gerais\n\nFile: \`.conventions/team/regras-gerais.md\`\n\n- Leia ao revisar.\n`,
  );
});

test('unrelated authored files are never read or changed', async () => {
  const files = {
    'project.yml': 'invalid: [yaml\n',
    'notes/testing.md': '# Authored text outside convention discovery.\n',
    'docs/testing.md': '# Unrelated instructions.\n',
  };
  const fs = client({
    ...files,
    '.conventions/testing.md': convention(),
  });
  const originalRead = fs.io.read;
  fs.io.read = (path) => {
    for (const file of Object.keys(files))
      assert.notEqual(path, join(fs.root, file));
    return originalRead(path);
  };
  for (const [command, options] of [
    ['install', { dryRun: true }],
    ['validate', {}],
    ['sync', { check: true }],
    ['install', {}],
    ['sync', {}],
  ]) {
    const response = await invoke(fs, command, options);
    assert.equal(
      response.exitCode,
      options.check ? 1 : 0,
      JSON.stringify(response.result),
    );
    assert.ok(
      response.result.changes.every(({ path }) => !Object.hasOwn(files, path)),
    );
  }
  fs.io.read = originalRead;
  for (const [path, content] of Object.entries(files))
    assert.equal(fs.text(path), content);
  assert.match(fs.text('AGENTS.md'), /Testing/);
});

test('foreign skill contents stay opaque across all product operations', async () => {
  const base = '.agents/skills/third-party';
  const fs = client({
    [base + '/SKILL.md']: '---\nunknown: true\n---\n',
    [base + '/private']: 'unreadable',
    '.conventions/testing.md': convention(),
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
  for (const [command, options] of [
    ['install', { dryRun: true }],
    ['install', {}],
    ['validate', {}],
    ['sync', { dryRun: true }],
    ['sync', {}],
    ['sync', { check: true }],
  ]) {
    const response = await invoke(fs, command, options);
    assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  }
  const { selectConventions } =
    await import('../../skills/conventions-optimize/scripts/review-conventions.mjs');
  assert.equal(
    selectConventions({ repoRoot: fs.root }, { io: fs.io }).exitCode,
    0,
  );
  fs.put(
    '.conventions/testing.md',
    convention() + '[private](../.agents/skills/third-party/private)',
  );
  assert.equal(
    (await invoke(fs, 'validate')).result.diagnostics[0].code,
    'RESOURCE_LINK',
  );
  assert.deepEqual(accesses, []);
  assert.ok(
    fs.writes.every(([, path]) => !path.startsWith(join(fs.root, base))),
  );
});

test('sync detects an index changed immediately after replacement', async () => {
  const fs = client({ '.conventions/testing.md': convention() });
  const rename = fs.io.rename;
  fs.io.rename = (from, to) => {
    rename(from, to);
    fs.put('AGENTS.md', 'concurrent edit');
  };
  const response = await invoke(fs);
  assert.equal(response.exitCode, 3);
  assert.equal(response.result.diagnostics[0].code, 'INDEX_CHANGED');
  assert.equal(response.result.changes[0].status, 'completed');
  assert.equal(fs.text('AGENTS.md'), 'concurrent edit');
});

test('generation preserves a non-Latin title, trigger, file path and body', async () => {
  const title = '\u958b\u767a\u898f\u7d04';
  const trigger = '\u958b\u767a\u6642\u306b\u8aad\u3080\u3002';
  const body = `\n# ${title}\n\n\u898f\u7d04\u3092\u5b88\u308b\u3002\n`;
  const source = `---\ntrigger:\n  - ${trigger}\n---\n${body}`;
  const path = `.conventions/${title}.md`;
  const fs = client({ [path]: source });
  assert.equal((await invoke(fs)).exitCode, 0);
  assert.equal(fs.text(path), source);
  assert.equal(
    fs.text('AGENTS.md'),
    `${INDEX_HEADER}\n### ${title}\n\nFile: \`${path}\`\n\n- ${trigger}\n`,
  );
  assert.equal((await invoke(fs)).result.changes.length, 0);
});

test('first sync generates an empty index and sync indexes a first authored convention', async () => {
  const fs = client();
  assert.equal((await invoke(fs)).exitCode, 0);
  assert.equal(fs.text('AGENTS.md'), INDEX_HEADER);
  fs.put('.conventions/testing.md', convention());
  assert.equal((await invoke(fs, 'sync')).exitCode, 0);
  assert.match(fs.text('AGENTS.md'), /Testing/);
});

test('private validate/check are offline, write-free, and do not need unrelated operational skills', async () => {
  const fs = client();
  assert.equal((await invoke(fs, 'validate')).exitCode, 0);
  assert.equal(fs.writes.length, 0);
  const check = await invoke(fs, 'sync', { check: true });
  assert.equal(check.exitCode, 1);
  assert.equal(fs.writes.length, 0);
  assert.equal((await invoke(fs, 'sync')).exitCode, 0);
  assert.equal((await invoke(fs, 'sync', { check: true })).exitCode, 0);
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
  const fs = client({
    ...metadata,
    '.agents/skills/review/SKILL.md': skill('review'),
    '.agents/skills/check/SKILL.md': skill('check'),
  });
  for (const [command, options] of [
    ['install', { dryRun: true }],
    ['validate', {}],
    ['sync', { dryRun: true }],
    ['sync', { check: true }],
  ]) {
    const response = await invoke(fs, command, options);
    assert.equal(response.exitCode, options.check ? 1 : 0);
    assert.equal(fs.writes.length, 0);
    assert.ok(
      response.result.changes.every(
        ({ path }) => !Object.hasOwn(metadata, path),
      ),
    );
  }
  assert.equal((await invoke(fs)).exitCode, 0);
  fs.put('.conventions/testing.md', convention());
  const before = fs.writes.length;
  assert.equal((await invoke(fs, 'sync', { dryRun: true })).exitCode, 0);
  assert.equal((await invoke(fs, 'sync', { check: true })).exitCode, 1);
  assert.equal(fs.writes.length, before);
  assert.equal((await invoke(fs, 'sync')).exitCode, 0);
  assert.equal((await invoke(fs, 'sync', { check: true })).exitCode, 0);
  for (const [path, content] of Object.entries(metadata))
    assert.deepEqual(fs.io.read(join(fs.root, path)), content);
  assert.deepEqual(
    fs.io.read(join(fs.root, '.agents/skills/review/SKILL.md')),
    skill('review'),
  );
});

test('regular files cannot occupy packaged skill directories', async () => {
  for (const id of PRODUCT_SKILLS) {
    const path = `.agents/skills/${id}`;
    const fs = client({ [path]: 'Protected authored file.\n' });
    for (const [command, options] of [
      ['install', { dryRun: true }],
      ['install', {}],
    ]) {
      const response = await invoke(fs, command, options);
      assert.equal(response.exitCode, 2);
      assert.equal(response.result.diagnostics[0].code, 'PATH_TYPE');
      assert.equal(fs.writes.length, 0);
      assert.equal(fs.text(path), 'Protected authored file.\n');
    }
  }
});
test('manual root AGENTS blocks only sync while invalid authored input also blocks validation', async () => {
  for (const files of [
    { 'AGENTS.md': '# Handwritten\n' },
    {
      '.conventions/testing.md': convention().replace(
        'trigger:',
        'unknown: true\ntrigger:',
      ),
    },
  ]) {
    const fs = client(files);
    for (const [command, options] of [
      ['validate', {}],
      ['sync', {}],
      ['sync', { check: true }],
    ]) {
      const response = await invoke(fs, command, options);
      assert.equal(
        response.exitCode,
        command === 'validate' && files['AGENTS.md'] ? 0 : 2,
      );
      assert.equal(fs.writes.length, 0);
      for (const [path, content] of Object.entries(files))
        assert.equal(fs.text(path), content);
    }
  }
});

test('nested convention body links resolve at their final path and trigger links resolve in AGENTS', async () => {
  const path = '.conventions/team/testing.md';
  const ownBody = '[Own](#testing) [Project](../../../README.md)\n';
  const fs = client({ [path]: convention() + ownBody });
  assert.equal((await invoke(fs)).exitCode, 0);
  assert.equal(fs.text(path), convention() + ownBody);
  for (const text of [
    convention() + '[Other](../other.md)\n',
    convention('Testing', '"[Other](.conventions/other.md) before testing."'),
  ]) {
    const rejected = client({
      [path]: text,
      '.conventions/other.md': convention('Other'),
    });
    const response = await invoke(rejected);
    assert.equal(response.exitCode, 2);
    assert.equal(response.result.diagnostics[0].code, 'RESOURCE_LINK');
    assert.equal(rejected.writes.length, 0);
    assert.equal(rejected.text(path), text);
  }
});
test('the public source package installs skills and synchronizes its own authored conventions', async () => {
  const authored = convention().replaceAll('\n', '\r\n');
  const files = {
    'package.json': JSON.stringify({
      name: '@devel-solid/conventions',
      bin: { conventions: 'dist/cli.js' },
    }),
    '.conventions/testing.md': authored,
    '.agents/skills/conventions-publish/SKILL.md': skill('conventions-publish'),
  };
  const fs = client(files);
  assert.equal((await invoke(fs, 'validate')).exitCode, 0);
  assert.equal(fs.writes.length, 0);
  assert.equal((await invoke(fs, 'install')).exitCode, 0);
  assert.equal((await invoke(fs)).exitCode, 0);
  assert.equal((await invoke(fs, 'sync', { check: true })).exitCode, 0);
  assert.equal((await invoke(fs)).result.changes.length, 0);
  for (const [path, content] of Object.entries(files))
    assert.deepEqual(
      fs.io.read(join(fs.root, path)),
      typeof content === 'string' ? bytes(content) : content,
    );
  fs.put(
    '.conventions/testing.md',
    convention('Testing', 'Read when checking changes.'),
  );
  assert.equal((await invoke(fs, 'sync')).exitCode, 0);
  assert.match(fs.text('AGENTS.md'), /Read when checking changes/);
});

test('installed package targets and descendants are protected before mutation', async () => {
  const identity = JSON.stringify({
    name: '@devel-solid/conventions',
    bin: { conventions: 'dist/cli.js' },
  });
  for (const location of [
    'node_modules/@devel-solid/conventions',
    'node_modules/conventions',
  ]) {
    const fs = client({ [`${location}/package.json`]: identity });
    fs.put(`${location}/nested/project.txt`, 'Preserved');
    for (const target of [location, `${location}/nested`])
      for (const command of ['install', 'sync', 'validate']) {
        const response = await execute(
          command,
          { repoRoot: join(fs.root, target) },
          { io: fs.io, resources },
        );
        assert.equal(response.exitCode, 2);
        assert.equal(response.result.diagnostics[0].code, 'PACKAGE_TARGET');
        assert.equal(fs.writes.length, 0);
      }
    assert.equal((await invoke(fs)).exitCode, 0);
    assert.equal(fs.text(`${location}/nested/project.txt`), 'Preserved');
  }
});

test('safe path preflight rejects symlinks, hardlinks, and portable aliases before mutation', async () => {
  for (const overrides of [{ kind: 'link' }, { nlink: 2 }]) {
    const fs = client();
    fs.put('.conventions/testing.md', convention(), overrides);
    assert.equal((await invoke(fs)).exitCode, 2);
    assert.equal(fs.writes.length, 0);
  }
  const fs = client({
    '.Conventions/testing.md': convention(),
  });
  assert.equal((await invoke(fs)).exitCode, 2);
  assert.equal(fs.writes.length, 0);
  const collision = client({
    '.conventions/team/testing.md': convention(),
    '.conventions/TEAM/other.md': convention('Other'),
  });
  const response = await invoke(collision);
  assert.equal(response.exitCode, 2);
  assert.equal(response.result.diagnostics[0].code, 'PATH_ALIAS');
  assert.equal(collision.writes.length, 0);
});
test('partial file failure report completed/pending effects and retry converges', async () => {
  const path = '.conventions/testing.md';
  const authored = bytes(convention().replaceAll('\n', '\r\n'));
  const fs = memory({ [path]: authored }),
    original = fs.io.rename;
  let count = 0;
  fs.io.rename = (...args) => {
    if (++count === 3) throw new Error('unit failure');
    original(...args);
  };
  const failed = await invoke(fs, 'install');
  assert.equal(failed.exitCode, 3);
  assert.ok(failed.result.changes.some((c) => c.status === 'completed'));
  assert.ok(failed.result.changes.some((c) => c.status === 'pending'));
  assert.deepEqual(fs.io.read(join(fs.root, path)), authored);
  fs.io.rename = original;
  assert.equal((await invoke(fs, 'install')).exitCode, 0);
  assert.equal((await invoke(fs, 'install')).result.changes.length, 0);
  assert.deepEqual(fs.io.read(join(fs.root, path)), authored);
});

test('authored edits and deletions update only the index and are never recreated', async () => {
  const path = '.conventions/nested/testing.md';
  const fs = client({ [path]: convention() });
  assert.equal((await invoke(fs)).exitCode, 0);
  const edited = bytes(
    convention('Testing', 'Read before changing tests.') +
      '\nAuthor keeps  trailing spaces.  \n',
  );
  fs.put(path, edited);
  let before = fs.writes.length;
  assert.equal((await invoke(fs, 'validate')).exitCode, 0);
  assert.equal((await invoke(fs, 'sync', { check: true })).exitCode, 1);
  assert.equal(fs.writes.length, before);
  assert.equal((await invoke(fs, 'sync')).exitCode, 0);
  assert.match(fs.text('AGENTS.md'), /Read before changing tests/);
  assert.deepEqual(fs.io.read(join(fs.root, path)), edited);
  fs.nodes.delete(join(fs.root, path));
  before = fs.writes.length;
  assert.equal((await invoke(fs, 'sync', { check: true })).exitCode, 1);
  assert.equal(fs.writes.length, before);
  assert.equal((await invoke(fs)).exitCode, 0);
  assert.equal(fs.text('AGENTS.md'), INDEX_HEADER);
  assert.equal(fs.nodes.has(join(fs.root, path)), false);
  assert.equal((await invoke(fs, 'sync')).result.changes.length, 0);
  assert.equal((await invoke(fs)).result.changes.length, 0);
});

test('private argument parser rejects public commands, unknown flags and incompatible modes', async () => {
  for (const args of [
    ['install'],
    ['init'],
    ['update'],
    ['validate', '--check'],
    ['sync', '--unknown'],
    ['sync', '--json', '--json'],
    ['sync', '--dry-run', '--check'],
  ])
    assert.equal((await run(args)).exitCode, 2);
});

test('skill resource aliases reject local paths, remote URLs, HTML entities, case and suffixes', () => {
  const make = (text) => ({
    id: 'review',
    source: 'local',
    path: '.agents/skills/review',
    files: {
      'SKILL.md': bytes(Buffer.from(skill('review')).toString() + text),
      'references/note.md': bytes('Own support.\n'),
    },
  });
  const other = {
    id: 'other',
    source: 'local',
    path: '.agents/skills/other',
    files: { 'SKILL.md': skill('other') },
  };
  for (const text of [
    '```sh\nnode .agents/skills/other/scripts/check.mjs\n```\n',
    'node .AGENTS/SKILLS/OTHER/scripts/check.mjs\n',
    '[Other](https://example.org/team/blob/main/skills/other/SKILL.md?raw=1#start)',
    '[Other](https://example.org/team/tree/main/skills/%6Fther/references/rule.md)',
    '[Other](https://example.org/team/tree/main/skills/other/)',
    '<a title=">" href="../&#111;ther/SKILL.md">Other</a>',
    '[Other](skill://other)',
    '[Rule](https://example.org/team/blob/main/.conventions/testing.md)',
    '[Directory](https://example.org/team/.conventions/team/)',
    '[Skills](/.agents/skills)',
    '[Skills](https://example.org/team/skills/)',
  ])
    assert.throws(
      () => validateResources({ skills: [make(text), other] }),
      /cross-resource|Fixed/,
    );
  validateResources({
    skills: [
      make(
        '[Own](references/note.md) [Ordinary](https://example.org/guide)\n<!-- <a href="../other/SKILL.md">Example</a> -->\n',
      ),
      other,
    ],
  });
  assert.throws(
    () =>
      uniquePaths([
        'skills/review/Scripts/a.mjs',
        'skills/review/scripts/b.mjs',
      ]),
    /alias/,
  );
});

test('install replaces proven managed file and directory topologies without adopting unrelated paths', async () => {
  const fs = memory();
  assert.equal((await invoke(fs, 'install')).exitCode, 0);
  const id = 'conventions-build',
    base = `.agents/skills/${id}`;
  fs.put(`${base}/support/item.mjs`, 'obsolete support');
  let upgraded = {
    ...resources,
    skills: {
      ...resources.skills,
      [id]: { ...resources.skills[id], support: bytes('one regular file') },
    },
  };
  let response = await execute(
    'install',
    { repoRoot: fs.root },
    { io: fs.io, resources: upgraded },
  );
  assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  assert.equal(fs.text(`${base}/support`), 'one regular file');
  upgraded = {
    ...resources,
    skills: {
      ...resources.skills,
      [id]: {
        ...resources.skills[id],
        'support/item.mjs': bytes('nested again'),
      },
    },
  };
  response = await execute(
    'install',
    { repoRoot: fs.root },
    { io: fs.io, resources: upgraded },
  );
  assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  assert.equal(fs.text(`${base}/support/item.mjs`), 'nested again');
  fs.put('.agents/skills/unrelated/support', 'authored');
  assert.equal((await invoke(fs, 'install')).exitCode, 0);
  assert.equal(fs.text('.agents/skills/unrelated/support'), 'authored');
});

test('index bytes are fixed, sorted, escaped and independent of source order', () => {
  const inputs = [
    {
      path: '.conventions/z pasta/(dados)/seguranca-dados.md',
      text: convention(
        'Segurança [dados]',
        '"Consultar ao manipular\\r\\ndados **sensíveis**."',
      ),
    },
    {
      path: '.conventions/testes.md',
      text: convention('Testes', 'consultar ao criar ou alterar testes.'),
    },
  ];
  const expected =
    '---\ngeneratedBy: "@devel-solid/conventions"\n---\n\n# AGENTS.md\n\n' +
    '### Testes\n\nFile: `.conventions/testes.md`\n\n- consultar ao criar ou alterar testes.\n\n' +
    '### Segurança \\[dados\\]\n\nFile: `.conventions/z pasta/(dados)/seguranca-dados.md`\n\n- Consultar ao manipular dados **sensíveis**.\n';
  assert.equal(render(inputs).get('AGENTS.md'), expected);
  assert.equal(render([...inputs].reverse()).get('AGENTS.md'), expected);
  assert.equal(render([]).get('AGENTS.md'), INDEX_HEADER);
});

test('index blocks preserve trigger order and raw paths containing Markdown delimiters', () => {
  const path = '.conventions/team `[notes]/testing.md';
  const triggers = [
    'Read when writing\r\n tests **carefully**.',
    'Read when reviewing [test results](README.md#results).',
  ];
  const text = `---\ntrigger: ${JSON.stringify(triggers)}\n---\n# Testing\n`;
  const output = render([{ path, text }]).get('AGENTS.md');
  assert.equal(
    output,
    `${INDEX_HEADER}\n### Testing\n\nFile: \`\`${path}\`\`\n\n- Read when writing tests **carefully**.\n- Read when reviewing [test results](README.md#results).\n`,
  );
  const nodes = parseMarkdown(output).children;
  const file = nodes.find(
    (node) => node.type === 'paragraph' && node.children[0]?.value === 'File: ',
  );
  assert.equal(file.children[1].type, 'inlineCode');
  assert.equal(file.children[1].value, path);
  const list = nodes.find((node) => node.type === 'list');
  assert.equal(list.children.length, 2);
});

test('block-like trigger prefixes stay inline within one bullet per item', () => {
  const triggers = [
    '# A heading-shaped condition',
    '- A nested-list-shaped condition',
    '1. An ordered-list-shaped condition',
    '[ref]: https://example.org/guide',
    '```javascript',
    '~~~markdown',
    '---',
    '> A quotation-shaped condition',
    '<div>A block-shaped condition</div>',
    '**Inline** `code` and [a link](README.md) remain Markdown.',
    'Read about the literal `<!-- comment -->`.',
    '___',
    '_ _ _',
    'The final condition remains visible.',
  ];
  const output = render([
    {
      path: '.conventions/testing.md',
      text: `---\ntrigger: ${JSON.stringify(triggers)}\n---\n# Testing\n`,
    },
  ]).get('AGENTS.md');
  const nodes = parseMarkdown(output).children;
  const lists = nodes.filter((node) => node.type === 'list');
  assert.equal(lists.length, 1);
  assert.equal(lists[0].children.length, triggers.length);
  for (const item of lists[0].children) {
    assert.equal(item.children.length, 1);
    assert.equal(item.children[0].type, 'paragraph');
  }
  const inline = lists[0].children[9].children[0].children;
  assert.ok(inline.some((node) => node.type === 'strong'));
  assert.ok(inline.some((node) => node.type === 'inlineCode'));
  assert.ok(inline.some((node) => node.type === 'link'));
  assert.equal(
    lists[0].children.at(-1).children[0].children[0].value,
    triggers.at(-1),
  );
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
    const fs = client({ 'AGENTS.md': root });
    for (const [command, options] of [
      ['sync', {}],
      ['sync', { dryRun: true }],
      ['sync', { check: true }],
    ]) {
      const response = await invoke(fs, command, options);
      assert.equal(response.exitCode, 2);
      assert.equal(response.result.diagnostics[0].code, 'DOCUMENT_CONFLICT');
      assert.equal(fs.writes.length, 0);
    }
  }
  const owned =
    "---\r\ngeneratedBy: '@devel-solid/conventions'\r\n---\r\nChanged body.\r\n";
  assert.equal(isGenerated(bytes(owned)), true);
  const fs = client({ 'AGENTS.md': owned });
  assert.equal((await invoke(fs)).exitCode, 0);
  assert.equal(fs.text('AGENTS.md'), INDEX_HEADER);
});

test('comment-bearing discovery triggers are rejected before any planned writes', async () => {
  for (const trigger of [
    'consultar <!-- hidden --> ao testar.',
    '> <!-- hidden -->',
    'texto\n<!-- hidden -->',
  ]) {
    const fs = client({
      '.conventions/testing.md': convention(
        'Testing',
        JSON.stringify(trigger),
      ).replace('trigger:\n', 'trigger:\n  - Read when testing.\n'),
    });
    const response = await invoke(fs);
    assert.equal(response.exitCode, 2);
    assert.equal(response.result.diagnostics[0].code, 'SOURCE_TRIGGER');
    assert.equal(fs.writes.length, 0);
  }
  validateConvention(
    convention('Testing', "'consultar o literal `<!-- comment -->`.'"),
    'testing.md',
  );
});

test('normalized discovery triggers retain cross-resource link validation', async () => {
  for (const trigger of [
    '> [Other](.conventions/other.md)',
    '[Other](.agents/skills/review/SKILL.md)\nwhen editing tests.',
    '<div><a href=".conventions/other.md">Other</a></div>',
  ]) {
    const fs = client({
      '.conventions/testing.md': convention(
        'Testing',
        JSON.stringify(trigger),
      ).replace('trigger:\n', 'trigger:\n  - Read when testing.\n'),
    });
    const response = await invoke(fs);
    assert.equal(response.exitCode, 2);
    assert.equal(response.result.diagnostics[0].code, 'RESOURCE_LINK');
    assert.equal(fs.writes.length, 0);
  }
});

test('multiline setext convention titles occupy one index line', () => {
  const document = render([
    {
      path: '.conventions/testing-policy.md',
      text: '---\ntrigger:\n  - Read before testing.\n---\n\nTesting\npolicy\n======\n\nKeep useful rules.\n',
    },
  ]).get('AGENTS.md');
  assert.equal(
    document,
    '---\ngeneratedBy: "@devel-solid/conventions"\n---\n\n# AGENTS.md\n\n### Testing policy\n\nFile: `.conventions/testing-policy.md`\n\n- Read before testing.\n',
  );
});

test('installation repairs missing skill resources and ensures the convention directory', async () => {
  const base = `.agents/skills/${PRODUCT_SKILLS[0]}`;
  const state = client({
    [`${base}/SKILL.md`]: resources.skills[PRODUCT_SKILLS[0]]['SKILL.md'],
    'AGENTS.md': '# Authored root',
  });
  const preview = await invoke(state, 'install', { dryRun: true });
  assert.equal(preview.exitCode, 0);
  assert.equal(state.writes.length, 0);
  assert.ok(
    preview.result.changes.some((c) =>
      c.path.endsWith('scripts/build-agents.mjs'),
    ),
  );
  assert.equal((await invoke(state, 'install')).exitCode, 0);
  assert.equal(state.nodes.has(join(state.root, '.conventions')), true);
  assert.equal(state.text('AGENTS.md'), '# Authored root');
  assert.equal((await invoke(state, 'install')).result.changes.length, 0);
  assert.equal((await invoke(state, 'install')).exitCode, 0);
  assert.equal(
    state.io.info(join(state.root, '.conventions')).kind,
    'directory',
  );
});

test('recognized installation can recover a sibling without an entry, but ambiguous entries remain protected', async () => {
  const [id, other] = PRODUCT_SKILLS;
  const base = `.agents/skills/${id}`;
  const sibling = `.agents/skills/${other}`;
  const fs = client({
    [`${base}/SKILL.md`]: resources.skills[id]['SKILL.md'],
    [`${sibling}/obsolete.mjs`]: 'partial support',
  });
  assert.equal((await invoke(fs, 'install')).exitCode, 0);
  assert.equal(fs.nodes.has(join(fs.root, `${sibling}/obsolete.mjs`)), false);
  for (const entry of [
    '# Authored local procedure',
    '---\nname: other\nmetadata: {generatedBy: "@devel-solid/conventions", generatorVersion: "0.6.0"}\n---\n',
    '---\nname: conventions-build\nmetadata: {generatedBy: "@devel-solid/conventions", generatorVersion: invalid}\n---\n',
  ]) {
    const fs = client({
      [`${base}/SKILL.md`]: resources.skills[id]['SKILL.md'],
      [`${sibling}/SKILL.md`]: entry,
    });
    assert.equal(
      (await invoke(fs, 'install')).result.diagnostics[0].code,
      'SKILL_CONFLICT',
    );
    assert.equal(fs.writes.length, 0);
    assert.equal(fs.text(`${sibling}/SKILL.md`), entry);
  }
  const partial = client({ [`${base}/notes.txt`]: 'unproven content' });
  assert.equal(
    (await invoke(partial, 'install')).result.diagnostics[0].code,
    'SKILL_CONFLICT',
  );
  assert.equal(partial.writes.length, 0);
});

test('install restores a missing refactoring skill without changing authored inputs', async () => {
  const authored = convention(
    'Fixture independence',
    'Read when changing fixtures.',
  );
  const fs = client({
    '.conventions/fixture-independence.md': authored,
    'AGENTS.md': '# Handwritten instructions\r\nKeep this exact content.\r\n',
    '.agents/skills/custom/SKILL.md': '# Unrelated authored skill',
  });
  for (const id of ['conventions-write', 'conventions-build'])
    for (const [path, content] of Object.entries(resources.skills[id]))
      fs.put(`.agents/skills/${id}/${path}`, content);
  const refactor = '.agents/skills/conventions-optimize';
  const preview = await invoke(fs, 'install', { dryRun: true });
  assert.equal(preview.exitCode, 0);
  assert.equal(fs.writes.length, 0);
  assert.ok(
    preview.result.changes.some((c) => c.path === `${refactor}/SKILL.md`),
  );
  assert.ok(
    preview.result.changes.some(
      (c) => c.path === `${refactor}/references/refactoring-examples.md`,
    ),
  );
  assert.ok(
    preview.result.changes.every((c) => c.path.startsWith(refactor + '/')),
  );
  const applied = await invoke(fs, 'install');
  assert.equal(applied.exitCode, 0);
  assert.deepEqual(
    applied.result.changes.map(({ status, ...effect }) => effect),
    preview.result.changes.map(({ status, ...effect }) => effect),
  );
  for (const [path, content] of Object.entries(
    resources.skills['conventions-optimize'],
  ))
    assert.deepEqual(fs.io.read(join(fs.root, refactor, path)), content);
  assert.equal(fs.text('.conventions/fixture-independence.md'), authored);
  assert.equal(
    fs.text('AGENTS.md'),
    '# Handwritten instructions\r\nKeep this exact content.\r\n',
  );
  assert.equal(
    fs.text('.agents/skills/custom/SKILL.md'),
    '# Unrelated authored skill',
  );
  assert.equal((await invoke(fs, 'install')).result.changes.length, 0);
});

test('install adds the optimization skill while preserving the former skill tree', async () => {
  const former = '.agents/skills/agentscli-optimize-conventions';
  const current = '.agents/skills/conventions-optimize';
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
  const fs = client({
    ...formerFiles,
    '.agents/skills/conventions-build/SKILL.md':
      resources.skills['conventions-build']['SKILL.md'],
  });
  const preview = await invoke(fs, 'install', { dryRun: true });
  assert.equal(preview.exitCode, 0);
  assert.equal(fs.writes.length, 0);
  assert.ok(
    preview.result.changes.some((c) => c.path === `${current}/SKILL.md`),
  );
  assert.ok(
    preview.result.changes.every((c) => !c.path.startsWith(former + '/')),
  );

  const applied = await invoke(fs, 'install');
  assert.equal(applied.exitCode, 0);
  assert.deepEqual(
    applied.result.changes.map(({ status, ...effect }) => effect),
    preview.result.changes.map(({ status, ...effect }) => effect),
  );
  for (const [path, content] of Object.entries(formerFiles))
    assert.deepEqual(fs.io.read(join(fs.root, path)), content);
  for (const [path, content] of Object.entries(
    resources.skills['conventions-optimize'],
  ))
    assert.deepEqual(fs.io.read(join(fs.root, current, path)), content);
  assert.equal((await invoke(fs, 'install')).result.changes.length, 0);
});

test('a foreign refactoring entrypoint blocks installation before any writes', async () => {
  const path = '.agents/skills/conventions-optimize/SKILL.md';
  const fs = client({
    '.agents/skills/conventions-build/SKILL.md':
      resources.skills['conventions-build']['SKILL.md'],
    [path]: '# Locally authored refactoring procedure',
  });
  const response = await invoke(fs, 'install');
  assert.equal(response.exitCode, 2);
  assert.equal(response.result.diagnostics[0].code, 'SKILL_CONFLICT');
  assert.equal(fs.writes.length, 0);
  assert.equal(fs.text(path), '# Locally authored refactoring procedure');
});

test('index sync reflects an authored split while preserving both replacement documents', async () => {
  const old = '.conventions/testing.md';
  const fs = client({ [old]: convention() });
  assert.equal((await invoke(fs)).exitCode, 0);
  fs.nodes.delete(join(fs.root, old));
  const replacements = {
    '.conventions/fixture-independence.md': convention(
      'Fixture independence',
      'Read when changing fixtures.',
    ),
    '.conventions/fixed-test-clocks.md': convention(
      'Fixed test clocks',
      'Read when testing elapsed time.',
    ),
  };
  for (const [path, content] of Object.entries(replacements))
    fs.put(path, content);
  const writes = fs.writes.length;
  const preview = await invoke(fs, 'sync', { dryRun: true });
  assert.equal(preview.exitCode, 0);
  assert.equal(fs.writes.length, writes);
  assert.deepEqual(
    preview.result.changes.map((c) => c.path),
    ['AGENTS.md'],
  );
  assert.equal((await invoke(fs)).exitCode, 0);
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
  assert.equal((await invoke(fs, 'sync', { check: true })).exitCode, 0);
});

test('install adopts empty target directories and preserves invalid authored content without reading it', async () => {
  const fs = client();
  const base = `.agents/skills/${PRODUCT_SKILLS[0]}`;
  fs.put(`${base}/placeholder`, '');
  fs.nodes.delete(join(fs.root, `${base}/placeholder`));
  assert.equal((await invoke(fs, 'install')).exitCode, 0);
  fs.put('.conventions/draft.md', new Uint8Array([255]));
  fs.put('AGENTS.md', new Uint8Array([255]));
  fs.put('.agents/skills/local/SKILL.md', '# Draft');
  const read = fs.io.read;
  fs.io.read = (path) => {
    assert.notEqual(path, join(fs.root, 'AGENTS.md'));
    assert.ok(!path.startsWith(join(fs.root, '.conventions')));
    assert.ok(!path.startsWith(join(fs.root, '.agents/skills/local')));
    return read(path);
  };
  assert.equal((await invoke(fs, 'install', { dryRun: true })).exitCode, 0);
  assert.equal((await invoke(fs, 'install')).exitCode, 0);
});

test('install validates complete package resources before any directory or file writes', async () => {
  for (const mutate of [
    (r) => delete r.skills[PRODUCT_SKILLS[1]],
    (r) =>
      delete r.skills[PRODUCT_SKILLS[1]]['scripts/THIRD-PARTY-NOTICES.txt'],
    (r) => delete r.skills[PRODUCT_SKILLS[0]]['references/writing-examples.md'],
    (r) => delete r.skills['conventions-optimize'],
    (r) =>
      delete r.skills['conventions-optimize'][
        'references/refactoring-examples.md'
      ],
    (r) => {
      r.skills[PRODUCT_SKILLS[1]]['scripts/lib/index.mjs'] = bytes('');
    },
    (r) => {
      r.skills[PRODUCT_SKILLS[0]]['SKILL.md'] = skill(PRODUCT_SKILLS[0]);
    },
  ]) {
    const fs = client();
    const assets = structuredClone(resources);
    mutate(assets);
    const response = await execute(
      'install',
      { repoRoot: fs.root },
      { io: fs.io, resources: assets },
    );
    assert.equal(response.exitCode, 3, JSON.stringify(response.result));
    assert.equal(fs.writes.length, 0);
  }
});

test('public installation rejects unsafe skill targets before creating conventions or writing resources', async () => {
  for (const override of [{ kind: 'link' }, { nlink: 2 }, { kind: 'other' }]) {
    const id = PRODUCT_SKILLS[0];
    const fs = client();
    fs.put(
      `.agents/skills/${id}/SKILL.md`,
      resources.skills[id]['SKILL.md'],
      override,
    );
    const response = await invoke(fs, 'install');
    assert.equal(response.exitCode, 2);
    assert.equal(response.result.diagnostics[0].code, 'PATH_UNSAFE');
    assert.equal(fs.writes.length, 0);
    assert.equal(fs.nodes.has(join(fs.root, '.conventions')), false);
  }
});
