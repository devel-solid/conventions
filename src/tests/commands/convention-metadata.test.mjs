import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validateConvention,
  validateInputs,
} from '../../commands/validate.mjs';
import {
  run,
  render,
  blocked,
  validationModes,
  assertFiles,
} from '../helpers/operations.mjs';
import { memory } from '../helpers/memory.mjs';

const path = 'conventions/rules/testing/test-focus.md';
const body = '\n# Test focus\n\nTest one observable behavior at a time.\n';
const hash = '0123456789abcdef'.repeat(4);
const document = (metadata = '') =>
  `---\ntrigger:\n  - Read when defining test cases.\n${metadata}---\n${body}`;
const marked = document(`reviewedHash: '${hash}'\n`);
const indexFor = (text) => render([{ path, text }]);
const identity = 'defaultConvention: conventions-cli\n';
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
  for (const [command, mode] of validationModes) {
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

test('identity and receipt fields leave the generated index unchanged', () => {
  const combined = document(identity + `reviewedHash: '${hash}'\n`);
  assert.equal(indexFor(combined), indexFor(document()));
  assert.equal(
    validateConvention(combined, path).defaultConvention,
    'conventions-cli',
  );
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

test('recording review metadata does not alter the generated index or authored bytes', async () => {
  const initial = document().replaceAll('\n', '\r\n');
  const reviewed = '\uFEFF' + marked.replaceAll('\n', '\r\n');
  assert.equal(indexFor(document()), indexFor(marked));
  const state = memory({ [path]: initial });
  await run(state);
  const index = state.text('AGENTS.md');
  state.put(path, reviewed);
  const before = state.writes.length;
  for (const [command, mode] of validationModes)
    assert.deepEqual((await run(state, command, mode)).changes, []);
  assert.equal(state.writes.length, before);
  assert.equal(state.text('AGENTS.md'), index);
  assertFiles(state, { [path]: reviewed });
});

test('malformed review metadata blocks validation and sync before writing an index', async () => {
  const authored = document("reviewedHash: 'broken'\n");
  const state = memory({ [path]: authored });
  for (const [command, mode] of validationModes) {
    await blocked(state, command, 'SOURCE_REVIEW_METADATA', mode);
    assert.equal(state.text(path), authored);
  }
});
