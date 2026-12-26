import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from './memory.mjs';
import {
  run,
  blocked,
  validationModes,
  assertFiles,
  convention,
  reviewFixture,
} from '../operations.mjs';
import {
  validateInputs,
  validateConvention,
  validateConventionFilename,
} from '../../../src/utils/validate.mjs';
import { EngineError } from '../../../src/utils/paths.mjs';

test('validation modes own their command lists and options', () => {
  const modes = validationModes();
  modes[1][1].dryRun = false;
  modes[2][1].check = false;
  modes.pop();
  assert.deepEqual(validationModes(), [
    ['validate'],
    ['sync', { dryRun: true }],
    ['sync', { check: true }],
    ['sync'],
  ]);
});

test(`conventions validates empty and populated convention trees`, async () => {
  const state = memory();
  await run(state, 'validate');
  state.put(
    'conventions/rules/equipe/regras-do-projeto.md',
    '---\ntrigger:\n  - Ao alterar o projeto.\n---\n# Regras do projeto\n\nPreserve as decisões existentes.\n',
  );
  await run(state, 'validate');
});

test('a missing or extra topic level blocks synchronization and identifies the source', async () => {
  for (const path of [
    'conventions/rules/commits.md',
    'conventions/rules/git/team/commits.md',
  ]) {
    const state = memory();
    await run(state);
    const index = state.text('AGENTS.md');
    state.put(path, convention('Commits'));
    for (const [command, mode] of validationModes()) {
      const error = await blocked(state, command, 'SOURCE_PATH', mode);
      assert.equal(error.path, path);
    }
    assert.equal(state.text('AGENTS.md'), index);
  }
});

test('portable filename collisions identify every affected topic in strict and diagnostic modes', async () => {
  for (const [first, second] of [
    ['errors.md', 'errors.md'],
    ['errors.md', 'Errors.MD'],
    ['한.md', '한.md'.normalize('NFD')],
  ]) {
    const paths = [
      `conventions/rules/api/${first}`,
      `conventions/rules/ui/${second}`,
    ];
    const rule = convention(first.slice(0, -3));
    const state = memory({ [paths[0]]: rule, [paths[1]]: rule });
    for (const [command, mode] of validationModes()) {
      const error = await blocked(
        state,
        command,
        'DUPLICATE_CONVENTION_FILENAME',
        mode,
      );
      for (const path of paths) assert.ok(error.message.includes(path));
    }
    const entries = validateInputs(state.root, state.io, {
      collectErrors: true,
    });
    assert.deepEqual(
      entries.map(({ error }) => error.path),
      paths,
    );
    for (const { error } of entries) {
      assert.equal(error.code, 'DUPLICATE_CONVENTION_FILENAME');
      for (const path of paths) assert.ok(error.message.includes(path));
    }
  }
});

test('authorship validation preserves handwritten root instructions without reading or planning their replacement', async () => {
  const handwritten =
    '# Handwritten instructions\r\nKeep existing policies.\r\n';
  const state = memory({ 'AGENTS.md': handwritten });
  const read = state.io.read;
  state.io.read = (path) => {
    assert.notEqual(path, join(state.root, 'AGENTS.md'));
    return read(path);
  };
  assert.deepEqual((await run(state, 'validate')).changes, []);
  state.io.read = read;
  assert.equal(state.text('AGENTS.md'), handwritten);
  for (const mode of [{}, { dryRun: true }, { check: true }])
    await blocked(state, 'sync', 'DOCUMENT_CONFLICT', mode);
});

test('an explicitly scoped filename repair makes strict authorship validation usable again', async () => {
  const original =
    '---\r\ntrigger:\r\n  - Read when changing tests.\r\n---\r\n# Test focus\r\n\r\nKeep one behavior per test.\r\n';
  const old = 'conventions/rules/testing/wrong-name.md';
  const target = 'conventions/rules/testing/test-focus.md';
  const state = memory({
    [old]: original,
    'notes/unrelated.md': 'Preserve this.',
  });
  await blocked(state, 'validate', 'SOURCE_FILENAME');
  // The agent applies the approved minimal repair, not the read-only checker.
  state.io.rename(join(state.root, old), join(state.root, target));
  await run(state, 'validate');
  assert.equal(state.text(target), original);
  assert.equal(state.text('notes/unrelated.md'), 'Preserve this.');
  const writes = state.writes.length;
  await run(state, 'validate');
  assert.equal(state.writes.length, writes);
});

test('a scalar trigger fails the list requirement without changing the rule or index', async () => {
  const path = 'conventions/rules/testing/testing.md';
  const source = '---\ntrigger: Read when testing.\n---\n# Testing\n';
  const files = { [path]: source, 'AGENTS.md': '# Authored instructions' };
  const state = memory(files);
  for (const [cmd, opt] of validationModes()) {
    const error = await blocked(state, cmd, 'SOURCE_TRIGGER', opt);
    assert.equal(error.path, path);
    assert.match(error.message, /nonempty YAML list of nonempty strings/);
    assertFiles(state, files);
  }
});

test('triggers require a nonempty list of nonempty texts and preserve item order', () => {
  const parse = (trigger) =>
    validateConvention(
      `---\ntrigger: ${JSON.stringify(trigger)}\n---\n# Testing\n`,
      'testing.md',
    );
  const triggers = [
    'Read when writing tests.',
    'Read when reviewing failures.',
  ];
  for (const items of [triggers, [triggers[0]]])
    assert.deepEqual(parse(items).trigger, items);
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
      () => parse(trigger),
      { code: 'SOURCE_TRIGGER', path: 'testing.md' },
      JSON.stringify(trigger),
    );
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

const { path, hash, document, marked, identity } = reviewFixture();
const translated = 'conventions/rules/equipe/manutencao.md';
const translation = document(identity).replace('Test focus', 'Manutenção');

test('only a nonempty defaultConvention string in leading metadata identifies a default', () => {
  for (const value of ['null', 'true', '42', "''", "'   '", '[]', '{}']) {
    assert.throws(
      () => validateConvention(document(`defaultConvention: ${value}\n`), path),
      { code: 'SOURCE_DEFAULT_CONVENTION', exitCode: 2, path },
    );
  }
  assert.throws(
    () => validateConvention(document(identity + 'unknown: true\n'), path),
    { code: 'FIELDS' },
  );
  assert.throws(() => validateConvention(document(identity + identity), path), {
    code: 'YAML',
  });
  const state = memory({
    [translated]: translation,
    [path]: document() + identity,
  });
  const [moved, ordinary] = validateInputs(state.root, state.io);
  assert.equal(moved.defaultConvention, 'conventions-cli');
  assert.equal(ordinary.defaultConvention, undefined);
  assert.equal(moved.title, 'Manutenção');
  assert.equal(moved.path, translated);
});

test('all duplicate claims are invalid and diagnosed together before writing', async () => {
  const files = { [path]: document(identity), [translated]: translation };
  const state = memory(files);
  for (const [command, mode] of validationModes()) {
    const error = await blocked(
      state,
      command,
      'DUPLICATE_DEFAULT_CONVENTION',
      mode,
    );
    for (const text of ['defaultConvention', ...Object.keys(files)])
      assert.ok(error.message.includes(text));
  }
  for (const entry of validateInputs(state.root, state.io, {
    collectErrors: true,
  })) {
    assert.equal(entry.defaultConvention, 'conventions-cli');
    assert.equal(entry.error.code, 'DUPLICATE_DEFAULT_CONVENTION');
    assert.equal(entry.error.path, entry.path);
  }
  assertFiles(state, files);
});

test('invalid agreements still claim their parseable identity', () => {
  const state = memory({
    [translated]: translation.replace('trigger:', 'unknown:'),
    [path]: document(identity),
  });
  const [broken, duplicate] = validateInputs(state.root, state.io, {
    collectErrors: true,
  });
  assert.equal(broken.defaultConvention, 'conventions-cli');
  assert.equal(broken.error.code, 'FIELDS');
  assert.equal(duplicate.error.code, 'DUPLICATE_DEFAULT_CONVENTION');
});

test('conventions with an optional review hash retain the parser result', () => {
  const expected = validateConvention(document(), path);
  assert.deepEqual(validateConvention(marked, path), expected);
});

test('review metadata accepts only SHA-256 hex strings', () => {
  for (const metadata of [
    'reviewedHash: null\n',
    'reviewedHash: 123\n',
    'reviewedHash: true\n',
    "reviewedHash: ''\n",
    `reviewedHash: '${'a'.repeat(63)}'\n`,
    `reviewedHash: '${'a'.repeat(65)}'\n`,
    `reviewedHash: '${hash.toUpperCase()}'\n`,
    `reviewedHash: 'sha256:${hash}'\n`,
    `reviewedHash: ['${hash}']\n`,
  ]) {
    assert.throws(
      () => validateConvention(document(metadata), path),
      { code: 'SOURCE_REVIEW_METADATA', exitCode: 2, path },
      metadata,
    );
  }
});

test('tracking metadata does not relax the remaining convention schema or YAML rules', () => {
  for (const metadata of [
    "reviewPolicyVersion: '1'\n",
    "lastReviewed: '2026-11-26'\n",
    "lastModified: '2026-11-26'\n",
    `reviewedHash: '${hash}'\nreviewedHash: '${hash}'\n`,
    "reviewPolicyVersion: '1'\nreviewPolicyVersion: '2'\n",
    `reviewedHash: &hash '${hash}'\nreviewPolicyVersion: *hash\n`,
    'reviewPolicyVersion: !!str 1\n',
  ])
    assert.throws(() => validateConvention(document(metadata), path), metadata);
  for (const text of [
    marked.replace('trigger:', 'unknown:'),
    document("reviewPolicyVersion: '1'\n").replace(
      'Read when defining test cases.',
      '',
    ),
    marked + '\n# Second live title\n',
  ])
    assert.throws(() => validateConvention(text, path));
});

test('malformed review metadata blocks validation and sync before writing an index', async () => {
  const authored = document("reviewedHash: 'broken'\n");
  const state = memory({ [path]: authored });
  for (const [command, mode] of validationModes()) {
    await blocked(state, command, 'SOURCE_REVIEW_METADATA', mode);
    assert.equal(state.text(path), authored);
  }
});
