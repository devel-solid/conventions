import assert from 'node:assert/strict';
import test from 'node:test';
import { validateConvention } from '../../commands/validate.mjs';
import {
  run,
  render,
  blocked,
  validationModes,
  assertFiles,
} from '../helpers/operations.mjs';
import { memory } from '../helpers/memory.mjs';

const path = '.conventions/test-focus.md';
const body = '\n# Test focus\n\nTest one observable behavior at a time.\n';
const hash = '0123456789abcdef'.repeat(4);
const document = (metadata = '') =>
  `---\ntrigger:\n  - Read when defining test cases.\n${metadata}---\n${body}`;
const marked = document(`reviewedHash: '${hash}'\n`);
const indexFor = (text) => render([{ path, text }]);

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
