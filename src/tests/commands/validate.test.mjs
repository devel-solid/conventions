import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from '../helpers/memory.mjs';
import { run, blocked, check, preview } from '../helpers/operations.mjs';

test(`conventions validates empty and populated convention trees`, async () => {
  const state = memory();
  await run(state, 'validate');
  state.put(
    '.conventions/regras-do-projeto.md',
    '---\ntrigger:\n  - Ao alterar o projeto.\n---\n# Regras do projeto\n\nPreserve as decisões existentes.\n',
  );
  await run(state, 'validate');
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
  const old = '.conventions/wrong-name.md';
  const target = '.conventions/test-focus.md';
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
