import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from './memory.mjs';
import {
  run,
  blocked,
  preview,
  check,
  assertFiles,
  convention,
  resources,
  skill,
  bytes,
} from './operations.mjs';
import { INDEX_HEADER } from '../../../cli/commands/sync.mjs';

const allModes = [
  ['install', preview],
  ['validate'],
  ['sync', preview],
  ['install'],
  ['sync'],
  ['sync', check],
];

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
