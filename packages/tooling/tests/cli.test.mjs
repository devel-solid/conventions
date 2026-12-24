import assert from 'node:assert/strict';
import { readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { commandGroups, commandNames } from '../src/utils/commands.mjs';
import { fixture } from './fixture.mjs';

function isolatedCli(t) {
  const project = fixture(t);
  for (const group of commandGroups()) {
    for (const name of commandNames(group)) {
      project.write(
        'automation/src/commands/' + group + '/' + name + '.mjs',
        "throw new Error('Unexpected command import');",
      );
    }
  }
  return project;
}

test('general and group help list available commands without importing operations', (t) => {
  const { run } = isolatedCli(t);
  const help = (...args) => {
    const result = run('tooling', [...args, '--help']);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return result.stdout;
  };
  const overview = help();
  assert.match(overview, /tooling <group> <operation>/);
  assert.ok(overview.includes(commandGroups().join(', ')));
  assert.match(overview, /tooling <group> --help/);
  for (const group of commandGroups()) {
    assert.equal(
      help(group).trim().split('Operations: ').at(-1),
      commandNames(group).join(', '),
    );
  }
});

test('invalid selectors fail before any command is loaded', (t) => {
  const { run } = isolatedCli(t);
  for (const args of [
    [],
    ['publish'],
    ['unknown', '--help'],
    ['git', 'pre-push'],
    ['ci', 'check-merge'],
    ['publish', 'chek-merge'],
    ['publish', 'host'],
    ['ci', '../publish/start'],
    ['constructor', 'toString'],
    ['publish', '--help', 'extra'],
  ]) {
    const result = run('tooling', args);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Usage: tooling/);
  }
});

test('a relocated CLI loads only the selected command and preserves arguments, streams and status', (t) => {
  const { root, write, run } = isolatedCli(t);
  const manifest = JSON.parse(
    readFileSync(join(root, 'automation/package.json'), 'utf8'),
  );
  const target = './src/moved-entry.mjs';
  renameSync(
    join(root, 'automation', manifest.bin.tooling),
    join(root, 'automation', target),
  );
  manifest.bin.tooling = target;
  write('automation/package.json', JSON.stringify(manifest));
  write(
    'automation/src/commands/publish/prepare.mjs',
    `
    import {readFileSync} from 'node:fs';
    export async function run(args) {
      console.log(JSON.stringify([args,process.env.MESSAGE,readFileSync(0,'utf8'),process.cwd()]));
      console.error('diagnostic');
      process.exitCode=7;
    }
  `,
  );
  const args = ['two words', '', '--flag', '*', '--help'];
  const result = run('tooling', ['publish', 'prepare', ...args], {
    env: { MESSAGE: 'café' },
    input: 'in\n',
  });
  assert.equal(result.status, 7, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [args, 'café', 'in\n', root]);
  assert.equal(result.stderr, 'diagnostic\n');
});

test('a loader failure remains an operational error', (t) => {
  const { run } = isolatedCli(t);
  const result = run('tooling', ['ci', 'plan']);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /Unexpected command import/);
  assert.doesNotMatch(result.stderr, /Usage: tooling/);
});
