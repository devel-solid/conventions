import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join, sep } from 'node:path';
import { memory } from '../helpers/memory.mjs';
import { verifiedRuntime, digest } from '../../load-runtime.mjs';
import { execute } from '../../runtime.mjs';
const entry =
  '---\nname: conventions-build\ndescription: Build requested instructions.\nlicense: MIT\nmetadata:\n  generatedBy: "@devel-solid/conventions"\n  generatorVersion: "0.4.0"\n---\n# Build\n';
const base = '.agents/skills/conventions-build';
function fixture(files = {}) {
  return memory({
    [`${base}/SKILL.md`]: entry,
    [`${base}/scripts/lib/index.mjs`]: 'export const local = true;\n',
    ...files,
  });
}

const expected = {
  caller: 'conventions-build',
  entry: digest(entry),
  runtime: digest('export const local = true;\n'),
};
function discover(state, load) {
  return verifiedRuntime(join(state.root, base), expected, {
    io: state.io,
    load,
  });
}
test('the resolver loads only a matching local runtime', async () => {
  const state = fixture();
  const url = await discover(state, async (url) => url);
  assert.ok(url.endsWith(base + '/scripts/lib/index.mjs'));
  await assert.rejects(
    verifiedRuntime(
      join(state.root, base),
      { ...expected, caller: 'conventions-optimize' },
      { io: state.io },
    ),
    /Mismatched skill/,
  );
  assert.equal(state.writes.length, 0);
});
test('a line ending edit to any pinned file blocks import and reports repair', async () => {
  for (const path of [base + '/SKILL.md', base + '/scripts/lib/index.mjs']) {
    const state = fixture();
    state.put(path, state.text(path).replaceAll('\n', '\r\n'));
    await assert.rejects(
      discover(state, () => assert.fail('Unexpected import')),
      /conventions install.*mismatched resource/,
    );
    assert.equal(state.writes.length, 0);
  }
  assert.notEqual(digest('\uFEFFAção\n'), digest('Ação\n'));
});
test('runtime discovery checks ancestor types without listing outside the project', async () => {
  const state = fixture();
  const names = state.io.names;
  state.io.names = (path) => {
    if (path !== state.root && !path.startsWith(state.root + sep))
      throw new Error('No permission to list this directory.');
    return names(path);
  };
  await discover(state, async () => true);
  state.nodes.set(dirname(state.root), { kind: 'link' });
  await assert.rejects(
    discover(state, async () => true),
    /without links/,
  );
});
test('reject missing, altered, mismatched, linked and aliased resources before import', async () => {
  const runtime = base + '/scripts/lib/index.mjs',
    stamp = base + '/SKILL.md';
  for (const alter of [
    (s) => s.nodes.delete(join(s.root, runtime)),
    (s) => s.put(runtime, 'other'),
    (s) => s.put(stamp, entry.replace('0.4.0', '1.0.0')),
    (s) => s.put(stamp, entry.replace('conventions-build', 'foreign')),
    (s) => s.put(stamp, entry, { kind: 'link' }),
    (s) => s.put(runtime, 'export const local = true;\n', { nlink: 2 }),
    (s) => s.put(base + '/scripts', '', { kind: 'link' }),
    (s) => s.put('.AGENTS/extra', 'alias'),
    (s) => s.put('.agents/skills/CONVENTIONS-BUILD/extra', 'alias'),
  ]) {
    const state = fixture();
    alter(state);
    let loaded = false;
    await assert.rejects(
      discover(state, async () => {
        loaded = true;
      }),
      /conventions install/,
    );
    assert.equal(loaded, false);
    assert.equal(state.writes.length, 0);
  }
});
function validateWithEngine(state) {
  return execute('validate', { repoRoot: state.root }, { io: state.io });
}

test(`conventions validates empty and populated convention trees`, async () => {
  const state = fixture();
  let response = await validateWithEngine(state);
  assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  assert.equal(state.writes.length, 0);
  state.put(
    '.conventions/regras-do-projeto.md',
    '---\ntrigger:\n  - Ao alterar o projeto.\n---\n# Regras do projeto\n\nPreserve as decisões existentes.\n',
  );
  response = await validateWithEngine(state);
  assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  assert.equal(state.writes.length, 0);
});

test(`conventions preserves unrelated authored files during validation`, async () => {
  const authored = 'this: [is not valid YAML';
  const state = fixture({ 'notes/project.yml': authored });
  const response = await validateWithEngine(state);
  assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  assert.equal(state.text('notes/project.yml'), authored);
  assert.equal(state.writes.length, 0);
});

test('authorship validation preserves handwritten root instructions without reading or planning their replacement', async () => {
  const handwritten =
    '# Handwritten instructions\r\nKeep existing policies.\r\n';
  const state = fixture({ 'AGENTS.md': handwritten });
  const read = state.io.read;
  state.io.read = (path) => {
    assert.notEqual(path, join(state.root, 'AGENTS.md'));
    return read(path);
  };
  const result = await validateWithEngine(state);
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.result.changes, []);
  assert.equal(state.writes.length, 0);
  state.io.read = read;
  assert.equal(state.text('AGENTS.md'), handwritten);
  for (const options of [{}, { dryRun: true }, { check: true }]) {
    const blocked = await execute(
      'sync',
      { repoRoot: state.root, ...options },
      { io: state.io },
    );
    assert.equal(blocked.exitCode, 2);
    assert.equal(blocked.result.diagnostics[0].code, 'DOCUMENT_CONFLICT');
    assert.equal(state.writes.length, 0);
  }
});

test('an explicitly scoped filename repair makes strict authorship validation usable again', async () => {
  const original =
    '---\r\ntrigger:\r\n  - Read when changing tests.\r\n---\r\n# Test focus\r\n\r\nKeep one behavior per test.\r\n';
  const old = '.conventions/wrong-name.md';
  const target = '.conventions/test-focus.md';
  const state = fixture({
    [old]: original,
    'notes/unrelated.md': 'Preserve this.',
  });
  const rejected = await validateWithEngine(state);
  assert.equal(rejected.exitCode, 2);
  assert.equal(rejected.result.diagnostics[0].code, 'SOURCE_FILENAME');
  assert.equal(state.writes.length, 0);
  // The agent applies the approved minimal repair, not the read-only checker.
  state.io.rename(join(state.root, old), join(state.root, target));
  const repaired = await validateWithEngine(state);
  assert.equal(repaired.exitCode, 0);
  assert.equal(state.text(target), original);
  assert.equal(state.text('notes/unrelated.md'), 'Preserve this.');
  const writes = state.writes.length;
  assert.equal((await validateWithEngine(state)).exitCode, 0);
  assert.equal(state.writes.length, writes);
});

test(`conventions validates the public source package through its installed build skill`, async () => {
  const state = fixture({
    'package.json': JSON.stringify({
      name: '@devel-solid/conventions',
      bin: { conventions: 'dist/cli.js' },
    }),
  });
  const response = await validateWithEngine(state);
  assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  assert.equal(state.writes.length, 0);
});
