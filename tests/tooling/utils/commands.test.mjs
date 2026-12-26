import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProgram } from '../../../tooling/utils/commands.mjs';

test('the facade declares the exact supported signatures', () => {
  const inventory = {};
  for (const group of createProgram().commands) {
    inventory[group.name()] = group.commands.map((command) => {
      const args = command.registeredArguments.map((arg) =>
        arg.required ? '<' + arg.name() + '>' : '[' + arg.name() + ']',
      );
      return [
        command.name(),
        ...args,
        ...command.options.map((o) => o.flags),
      ].join(' ');
    });
  }
  assert.deepEqual(inventory, {
    ci: [
      'inspect',
      'plan',
      'prepare',
      'upload',
      'verify --registry-only',
      'version',
    ],
    publish: [
      'check-merge <pr> <base> <head> <version>',
      'cleanup <branch> <pr> <base> <head> <version>',
      'prepare <base> <version>',
      'start',
      'verify <pr> <base> <head> <version>',
      'versions <base> [version] --head <sha>',
    ],
    repository: [
      'build',
      'check',
      'dogfood',
      'format --check',
      'inspect <archive>',
      'test',
    ],
  });
});

test('command trees isolate mutable definitions and option values', () => {
  const first = createProgram();
  const second = createProgram();
  const verify = (tree) =>
    tree.commands
      .find((c) => c.name() === 'ci')
      .commands.find((c) => c.name() === 'verify');
  verify(first).setOptionValue('registryOnly', true);
  verify(first).options.pop();
  for (const tree of [second, createProgram()]) {
    assert.deepEqual(verify(tree).opts(), {});
    assert.equal(verify(tree).options[0].long, '--registry-only');
  }
});

test('operation modules remain inactive on import', async (t) => {
  const unexpected = () => assert.fail('Unexpected command startup');
  t.mock.method(globalThis, 'fetch', unexpected);
  t.mock.method(console, 'log', unexpected);
  t.mock.method(console, 'error', unexpected);
  const cwd = process.cwd();
  for (const group of createProgram().commands) {
    for (const command of group.commands) {
      const module = await import(
        `../../../tooling/${group.name()}/${command.name()}.mjs`
      );
      assert.equal(typeof module.run, 'function');
      assert.equal(process.cwd(), cwd);
    }
  }
});
