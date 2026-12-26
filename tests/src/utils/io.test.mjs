import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from './memory.mjs';
import { createDisk } from '../../../src/utils/index.mjs';
import {
  run,
  blocked,
  convention,
  skill,
  assertFiles,
} from '../operations.mjs';

test('disk adapters can override methods independently', () => {
  const first = createDisk();
  const second = createDisk();
  first.read = () => assert.fail('unexpected read');
  assert.notEqual(second.read, first.read);
  assert.notEqual(createDisk().read, first.read);
});

test('in-memory adapters copy input, read and write bytes independently', () => {
  for (const input of [Buffer.from('ok'), new Uint8Array([111, 107])]) {
    const files = { source: input };
    const first = memory(files);
    const second = memory(files);
    const path = join(first.root, 'source');
    first.io.writeExclusive(join(first.root, 'copy'), input);
    input.fill(0);
    first.io.read(path).fill(0);
    assert.equal(first.text('source'), 'ok');
    assert.equal(first.text('copy'), 'ok');
    first.nodes.get(path).data.fill(0);
    assert.equal(second.text('source'), 'ok');
    assert.equal(first.text('copy'), 'ok');
  }
});

const packageManifest = JSON.stringify({
  name: '@devel-solid/conventions',
  bin: { conventions: 'dist/cli.js' },
});

test('the public source package synchronizes its own authored conventions', async () => {
  const authored = convention().replaceAll('\n', '\r\n');
  const files = {
    'package.json': packageManifest,
    'conventions/rules/testing/testing.md': authored,
    '.agents/skills/conventions-publish/SKILL.md': skill('conventions-publish'),
  };
  const fs = memory(files);
  await run(fs, 'validate');
  await run(fs);
  await run(fs, 'sync', { check: true });
  assert.equal((await run(fs)).changes.length, 0);
  assertFiles(fs, files);
  fs.put(
    'conventions/rules/testing/testing.md',
    convention('Testing', 'Read when checking changes.'),
  );
  await run(fs, 'sync');
  assert.match(fs.text('AGENTS.md'), /Read when checking changes/);
});

test('installed package targets and descendants are protected before mutation', async () => {
  for (const location of [
    'node_modules/@devel-solid/conventions',
    'node_modules/conventions',
  ]) {
    const fs = memory({ [`${location}/package.json`]: packageManifest });
    fs.put(`${location}/nested/project.txt`, 'Preserved');
    for (const target of [location, `${location}/nested`])
      for (const command of ['sync', 'validate']) {
        await blocked(fs, command, 'PACKAGE_TARGET', {
          repoRoot: join(fs.root, target),
        });
      }
    await run(fs);
    assert.equal(fs.text(`${location}/nested/project.txt`), 'Preserved');
  }
});

test('safe path preflight rejects symlinks, hardlinks, and portable aliases before mutation', async () => {
  for (const overrides of [{ kind: 'link' }, { nlink: 2 }]) {
    const fs = memory();
    fs.put('conventions/rules/testing/testing.md', convention(), overrides);
    await blocked(fs, 'sync');
  }
  const fs = memory({
    'Conventions/rules/testing/testing.md': convention(),
  });
  await blocked(fs, 'sync');
  const collision = memory({
    'conventions/rules/team/testing.md': convention(),
    'conventions/rules/TEAM/other.md': convention('Other'),
  });
  await blocked(collision, 'sync', 'PATH_ALIAS');
});

test('a wide topic is listed once per validation and aliases are checked again on the next pass', async () => {
  const state = memory();
  const topic = 'conventions/rules/team/';
  for (let i = 0; i < 40; i++)
    state.put(topic + 'rule-' + i + '.md', convention('Rule ' + i));
  const names = state.io.names;
  const calls = new Map();
  state.io.names = (path) => {
    calls.set(path, (calls.get(path) ?? 0) + 1);
    return names(path);
  };
  await run(state, 'validate');
  assert.deepEqual([...calls.values()], [1, 1, 1, 1]);
  state.put(topic + 'RULE-0.md', convention('Rule 0'));
  await blocked(state, 'validate', 'PATH_ALIAS');
  assert.equal(calls.get(join(state.root, topic.slice(0, -1))), 2);
});

test('a file replaced by a link after discovery is rejected before reading', async () => {
  const path = 'conventions/rules/team/testing.md';
  const state = memory({ [path]: convention() });
  const info = state.io.info;
  let visits = 0;
  state.io.info = (file) => {
    if (file === join(state.root, path) && ++visits === 2)
      return { kind: 'link' };
    return info(file);
  };
  state.io.read = () => assert.fail('unsafe read');
  await blocked(state, 'validate', 'PATH_UNSAFE');
});
