import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from '@devel-solid/conventions-utils/testing';
import { assess } from '../../src/utils/health.mjs';
import { codes, convention, createResources, run } from './operations.mjs';

test('recovery guidance invokes the project CLI for missing resources', () => {
  const fs = memory();
  const { diagnostics } = assess(fs.io, fs.root, createResources());
  for (const [code, action] of [
    ['SKILL_MISSING', 'install'],
    ['DEFAULT_MISSING', 'doctor --fix'],
    ['INDEX_MISSING', 'doctor --fix'],
  ]) {
    const finding = diagnostics.find((issue) => issue.code === code);
    assert.ok(
      finding?.message.includes('pnpm exec conventions ' + action),
      code,
    );
  }
  assert.deepEqual(fs.writes, []);
});

test('health assesses ownership and drift in one index read, even with invalid rules', async () => {
  const fs = memory();
  const resources = createResources();
  await run(fs, 'install', {}, 0, resources);
  const current = fs.text('AGENTS.md');
  const read = fs.io.read;
  let reads = 0;
  fs.io.read = (path) => {
    if (path === join(fs.root, 'AGENTS.md')) reads++;
    return read(path);
  };
  for (const [text, rule, issues] of [
    [current, undefined, []],
    [current, convention(), ['INDEX_STALE']],
    [current, '# Draft', ['SOURCE_TRIGGER']],
    ['# Local', '# Draft', ['SOURCE_TRIGGER', 'DOCUMENT_CONFLICT']],
  ]) {
    fs.put('AGENTS.md', text);
    if (rule) fs.put('conventions/rules/team/testing.md', rule);
    reads = 0;
    const health = assess(fs.io, fs.root, resources);
    assert.equal(reads, 1);
    assert.deepEqual(codes(health), issues);
    assert.equal(health.index.length, issues.includes('INDEX_STALE') ? 1 : 0);
  }
});
