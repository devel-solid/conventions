import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join, sep } from 'node:path';
import { memory } from '@devel-solid/conventions-utils/testing';
import { pathToFileURL } from 'node:url';
import { digest } from '@devel-solid/conventions-utils';
import { loadRuntime } from '../../src/utils/load-runtime.mjs';

const entry =
  '---\nname: conventions-write\ndescription: Write project conventions.\nlicense: MIT\nmetadata:\n  generatedBy: "@devel-solid/conventions"\n  generatorVersion: "0.4.0"\n---\n# Write\n';
const base = '.agents/skills/conventions-write';

function fixture(files = {}) {
  return memory({
    [`${base}/SKILL.md`]: entry,
    [`${base}/scripts/lib/index.mjs`]: 'export const local = true;\n',
    ...files,
  });
}

const expected = {
  caller: 'conventions-write',
  entry: digest(entry),
  runtime: digest('export const local = true;\n'),
};

function discover(state, load, caller = expected.caller) {
  return loadRuntime(
    pathToFileURL(join(state.root, base, 'scripts/sync.mjs')).href,
    { expected: { ...expected, caller }, io: state.io, load },
  );
}

test('the resolver loads only a matching local runtime', async () => {
  const state = fixture();
  const url = await discover(state, async (url) => url);
  assert.ok(url.endsWith(base + '/scripts/lib/index.mjs'));
  await assert.rejects(
    discover(state, undefined, 'conventions-optimize'),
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
      /pnpm exec conventions install.*mismatched resource/,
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
    (s) => s.put(stamp, entry.replace('conventions-write', 'foreign')),
    (s) => s.put(stamp, entry, { kind: 'link' }),
    (s) => s.put(runtime, 'export const local = true;\n', { nlink: 2 }),
    (s) => s.put(base + '/scripts', '', { kind: 'link' }),
    (s) => s.put('.AGENTS/extra', 'alias'),
    (s) => s.put('.agents/skills/CONVENTIONS-WRITE/extra', 'alias'),
  ]) {
    const state = fixture();
    alter(state);
    let loaded = false;
    await assert.rejects(
      discover(state, async () => {
        loaded = true;
      }),
      /pnpm exec conventions install/,
    );
    assert.equal(loaded, false);
    assert.equal(state.writes.length, 0);
  }
});
