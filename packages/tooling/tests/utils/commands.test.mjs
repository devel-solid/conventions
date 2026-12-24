import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  commandGroups,
  commandNames,
  findCommand,
} from '../../src/utils/commands.mjs';

test('the installed interface contains exactly the supported operations', () => {
  assert.deepEqual(commandGroups(), ['ci', 'publish', 'repository']);
  assert.deepEqual(commandNames('ci'), [
    'confirm',
    'inspect',
    'plan',
    'prepare',
    'upload',
    'verify',
    'version',
  ]);
  assert.deepEqual(commandNames('publish'), [
    'check-merge',
    'check-version',
    'cleanup',
    'host',
    'prepare',
    'start',
    'verify',
    'versions',
    'watch',
  ]);
  assert.deepEqual(commandNames('repository'), ['check']);
  commandGroups().pop();
  commandNames('repository').pop();
  assert.ok(commandGroups().includes('repository'));
  assert.deepEqual(commandNames('repository'), ['check']);
});

test('lookups return lazy loaders specific to the exact group and operation', () => {
  const loaders = new Set();
  for (const group of commandGroups()) {
    for (const operation of commandNames(group)) {
      const load = findCommand(group, operation);
      assert.equal(typeof load, 'function');
      loaders.add(load);
    }
  }
  assert.equal(loaders.size, 17);
  for (const group of ['dev', 'git', '__proto__', 'constructor', '../ci']) {
    assert.deepEqual(commandNames(group), []);
    assert.equal(findCommand(group, 'setup'), undefined);
  }
  for (const name of [
    'check-merge',
    'constructor',
    'toString',
    '../ci/plan',
    undefined,
  ]) {
    assert.equal(findCommand('ci', name), undefined);
  }
});

test('each loader imports its matching operation without starting it', async (t) => {
  const unexpected = () => assert.fail('Unexpected command startup');
  t.mock.method(globalThis, 'fetch', unexpected);
  t.mock.method(console, 'log', unexpected);
  t.mock.method(console, 'error', unexpected);
  for (const group of commandGroups()) {
    for (const name of commandNames(group)) {
      const command = await findCommand(group, name)();
      assert.equal(typeof command.run, 'function');
      assert.equal(
        command,
        await import(`../../src/commands/${group}/${name}.mjs`),
      );
    }
  }
});
