import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProgram } from '../../tooling/utils/commands.mjs';
import { fixture } from './fixture.mjs';

function isolatedCli(t) {
  const project = fixture(t);
  for (const group of createProgram().commands) {
    for (const command of group.commands) {
      project.write(
        `tooling/${group.name()}/${command.name()}.mjs`,
        "throw new Error('Unexpected command import');",
      );
    }
  }
  return project;
}

test('root, group and operation help list available commands without importing operations', (t) => {
  const { run } = isolatedCli(t);
  const help = (...args) => {
    const result = run('tools', [...args, '--help']);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return result.stdout;
  };
  const overview = help();
  assert.match(overview, /Usage: pnpm tools/);
  for (const group of createProgram().commands) {
    assert.ok(overview.includes(group.description()));
    const list = help(group.name());
    assert.doesNotMatch(list, /help \[command\]/);
    for (const command of group.commands) {
      assert.ok(list.includes(command.name()));
      assert.ok(list.includes(command.description()));
      const detail = help(group.name(), command.name());
      assert.ok(
        detail.startsWith(
          'Usage: pnpm tools ' + group.name() + ' ' + command.name(),
        ),
      );
      assert.ok(detail.includes(command.description()));
      for (const arg of command.registeredArguments)
        assert.ok(detail.includes(arg.name()));
      for (const option of command.options) {
        assert.ok(detail.includes(option.flags));
        assert.ok(detail.includes(option.description));
      }
    }
  }
});

test('invalid selectors, arguments and options fail before any command is loaded', (t) => {
  const { run } = isolatedCli(t);
  for (const args of [
    [],
    ['publish'],
    ['unknown', '--help'],
    ['git', 'pre-push'],
    ['ci', 'check-merge'],
    ['publish', 'help'],
    ['publish', 'prepare', 'base'],
    ['publish', 'verify', '1', 'base', 'head'],
    ['publish', 'cleanup', 'topic', '1', 'base', 'head', 'version', 'extra'],
    ['publish', 'check-merge', '1', 'base', 'head', 'version', 'extra'],
    ['publish', 'versions', 'base', '--head', 'sha'],
    ['publish', 'versions', 'base', 'version', '--head'],
    ['publish', 'versions', 'base', 'version', '--head', 'a', '--head=b'],
    ['repository', 'inspect'],
    ['repository', 'build', 'extra'],
    ['repository', 'format', '--check', '--check'],
    ['ci', 'verify', '--registry-only', '--registry-only'],
    ['ci', 'verify', '--unknown'],
    ['ci', 'upload', '--unknown'],
    ['publish', 'host'],
    ['ci', '../publish/start'],
    ['constructor', 'toString'],
    ['publish', '--help', 'extra'],
  ]) {
    const result = run('tools', args);
    assert.equal(result.status, 2, args.join(' ') + ': ' + result.stderr);
    assert.doesNotMatch(result.stderr, /Unexpected command import/);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Usage: pnpm tools/);
  }
});

test('close misspellings suggest a correction without executing it', (t) => {
  const { run } = isolatedCli(t);
  for (const [args, suggestion] of [
    [['repository', 'format', '--chek'], '--check'],
    [['publish', 'chek-merge'], 'check-merge'],
  ]) {
    const { status, stdout, stderr } = run('tools', args);
    assert.equal(status, 2);
    assert.equal(stdout, '');
    assert.ok(stderr.includes('Did you mean ' + suggestion + '?'));
    assert.doesNotMatch(stderr, /Unexpected command import/);
  }
});

test('the facade loads only the selected command and preserves arguments, streams and status', (t) => {
  const { root, write, run } = isolatedCli(t);
  write(
    'tooling/publish/versions.mjs',
    `
    import {readFileSync} from 'node:fs';
    export async function run(...args) {
      console.log(JSON.stringify([args,process.env.MESSAGE,readFileSync(0,'utf8'),process.cwd()]));
      console.error('diagnostic');
      process.exitCode=7;
    }
  `,
  );
  const args = ['two words', '*', '--head', 'revision'];
  const result = run('tools', ['publish', 'versions', ...args], {
    env: { MESSAGE: 'café' },
    input: 'in\n',
  });
  assert.equal(result.status, 7, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [
    ['two words', '*', { head: 'revision' }],
    'café',
    'in\n',
    root,
  ]);
  assert.equal(result.stderr, 'diagnostic\n');
});

test('a failed subprocess keeps its exit status without a usage error', (t) => {
  const { run } = fixture(t);
  const result = run('tools', ['repository', 'format', '--check'], {
    commands: { 'prettier --check .': 7 },
  });
  assert.equal(result.status, 7, result.stderr);
  assert.match(result.stderr, /Tool failed/);
  assert.doesNotMatch(result.stderr, /Usage: pnpm tools/);
});

test('a loader failure remains an operational error', (t) => {
  const { run } = isolatedCli(t);
  const result = run('tools', ['ci', 'plan']);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /Unexpected command import/);
  assert.doesNotMatch(result.stderr, /Usage: pnpm tools/);
});
