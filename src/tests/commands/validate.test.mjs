import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { validateInputs } from '../../commands/validate.mjs';
import { memory } from '../helpers/memory.mjs';
import {
  run,
  blocked,
  check,
  preview,
  convention,
  validationModes,
} from '../helpers/operations.mjs';

test(`conventions validates empty and populated convention trees`, async () => {
  const state = memory();
  await run(state, 'validate');
  state.put(
    'conventions/rules/equipe/regras-do-projeto.md',
    '---\ntrigger:\n  - Ao alterar o projeto.\n---\n# Regras do projeto\n\nPreserve as decisões existentes.\n',
  );
  await run(state, 'validate');
});

test('only rules under the public root enter the index, including new topics', async () => {
  const path = 'conventions/rules/billing/invoice-dates.md';
  const state = memory({
    '.conventions/testing.md': convention(),
    'conventions/unrelated.md': 'Not a rule.',
  });
  await run(state);
  assert.doesNotMatch(state.text('AGENTS.md'), /File:/);
  state.put(path, convention('Invoice dates'));
  await run(state);
  assert.ok(state.text('AGENTS.md').includes(`File: \`${path}\``));
  assert.doesNotMatch(state.text('AGENTS.md'), /Testing/);
  assert.equal(state.text('.conventions/testing.md'), convention());

  const moved = 'conventions/rules/accounting/invoice-dates.md';
  state.put(moved, state.text(path));
  state.io.unlink(join(state.root, path));
  await run(state);
  assert.deepEqual(state.text('AGENTS.md').match(/^File: .*$/gmu), [
    `File: \`${moved}\``,
  ]);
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
    for (const [command, mode] of validationModes) {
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
    for (const [command, mode] of validationModes) {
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
  for (const mode of [{}, preview, check])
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
