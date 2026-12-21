import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { helpText, parseArguments, runCli } from '../../../dist/cli.js';

function engineResult(command, exitCode = 0, changes = []) {
  return {
    exitCode,
    result: {
      schemaVersion: 1,
      command,
      ok: exitCode === 0,
      changes,
      diagnostics: [],
    },
  };
}

test('dispatch forwards root and read-only install preview', async () => {
  const calls = [];
  const response = await runCli(
    ['--repo-root', 'client', 'install', '--dry-run', '--json'],
    {
      cwd: resolve('workspace'),
      execute: async (...args) => {
        calls.push(args);
        return engineResult('install', 0, [
          {
            action: 'update',
            path: '.agents/skills/conventions-build/SKILL.md',
            status: 'pending',
          },
        ]);
      },
    },
  );
  assert.deepEqual(calls, [
    [
      'install',
      {
        repoRoot: resolve('workspace/client'),
        dryRun: true,
      },
    ],
  ]);
  assert.equal(response.exitCode, 0);
  assert.equal(response.stderr, '');
  const document = JSON.parse(response.stdout);
  assert.equal(document.changes[0].status, 'pending');
  assert.deepEqual(Object.keys(document), [
    'schemaVersion',
    'command',
    'ok',
    'changes',
    'diagnostics',
  ]);
  const preview = await runCli(['install', '--dry-run'], {
    execute: async () =>
      engineResult('install', 0, [
        {
          action: 'update',
          path: '.agents/skills/conventions-build/SKILL.md',
          status: 'pending',
        },
      ]),
  });
  assert.equal(
    preview.stdout,
    'Planned changes; no files written.\npending update: .agents/skills/conventions-build/SKILL.md\n',
  );
  assert.equal(preview.stderr, '');
});

test('unknown, private, misplaced, duplicate, and incompatible options never dispatch', async () => {
  const invalid = [
    [],
    ['unknown'],
    ['init'],
    ['update'],
    ['validate'],
    ['sync'],
    ['install', '--unknown'],
    ['install', '--check'],
    ['install', '--dry-run=true'],
    ['install', '--repo-root='],
    ['install', '--json', '--json'],
    ['install', 'extra'],
    ['--help', '--check'],
    ['--version', '--help'],
    ['--version', '--json'],
  ];
  for (const args of invalid) {
    let dispatched = false;
    const response = await runCli(args, {
      execute: async () => {
        dispatched = true;
        throw new Error('Unexpected dispatch');
      },
    });
    assert.equal(response.exitCode, 2, args.join(' '));
    assert.equal(dispatched, false, args.join(' '));
    assert.match(response.stderr || response.stdout, /USAGE/);
  }
});

test('help and standalone version use no runtime or project writes', async () => {
  const dependencies = {
    version: '0.1.0',
    execute: async () => {
      throw new Error('Help must not dispatch');
    },
  };
  assert.deepEqual(await runCli(['--version'], dependencies), {
    exitCode: 0,
    stdout: '0.1.0\n',
    stderr: '',
  });
  for (const args of [['--help'], ['install', '--help']]) {
    const response = await runCli(args, dependencies);
    assert.equal(response.exitCode, 0);
    assert.match(response.stdout, /conventions 0\.1\.0/);
    assert.match(response.stdout, /conventions install/);
    assert.match(response.stdout, /three product skills/);
    assert.match(response.stdout, /repeat the same/);
    assert.equal(response.stderr, '');
  }
  const help = await runCli(['--help', '--json'], dependencies);
  assert.equal(JSON.parse(help.stdout).command, 'help');
  assert.match(JSON.parse(help.stdout).text, /Git state/);
  assert.match(
    helpText('0.1.0'),
    /conventions-write to create or edit conventions/,
  );
  assert.match(helpText('0.1.0'), /AGENTS.md, local skills, Git state/);
});

test('JSON preserves drift, validation, and operational exit codes in one document', async () => {
  for (const exitCode of [0, 1, 2, 3]) {
    const expected = engineResult('install', exitCode, [
      {
        action: 'update',
        path: '.agents/skills/conventions-build/SKILL.md',
        status: 'pending',
      },
    ]);
    if (exitCode > 1)
      expected.result.diagnostics.push({
        code: 'FAILURE',
        message: 'Blocked.',
      });
    const response = await runCli(['install', '--json'], {
      execute: async () => expected,
    });
    assert.equal(response.exitCode, exitCode);
    assert.equal(response.stderr, '');
    assert.deepEqual(JSON.parse(response.stdout), expected.result);
    assert.equal(response.stdout.trimEnd().split('\n').length, 1);
  }
});

test('partial failures retain completed and pending effects without claiming success', async () => {
  const failed = engineResult('install', 3, [
    {
      action: 'update',
      path: '.agents/skills/conventions-build/SKILL.md',
      status: 'completed',
    },
    {
      action: 'update',
      path: '.agents/skills/conventions-build/SKILL.md',
      status: 'pending',
    },
  ]);
  failed.result.diagnostics.push({
    code: 'OPERATION_FAILED',
    message: 'Repeat install to finish.',
  });
  const response = await runCli(['install'], { execute: async () => failed });
  assert.equal(response.exitCode, 3);
  assert.match(response.stdout, /completed update: \.agents\/skills/);
  assert.match(response.stdout, /pending update: \.agents\/skills/);
  assert.match(response.stderr, /Repeat install/);
  assert.doesNotMatch(response.stdout, /Everything is up to date/);
});

test('unexpected boundary exceptions become operational results and usage remains JSON', async () => {
  const response = await runCli(['install', '--json'], {
    execute: async () => {
      throw new Error('Read failed.');
    },
  });
  assert.equal(response.exitCode, 3);
  assert.equal(response.stderr, '');
  assert.deepEqual(JSON.parse(response.stdout).diagnostics, [
    { code: 'OPERATION_FAILED', message: 'Read failed.' },
  ]);
  const usage = await runCli(['install', '--unknown', '--json']);
  assert.equal(usage.exitCode, 2);
  assert.equal(JSON.parse(usage.stdout).diagnostics[0].code, 'USAGE');
  assert.equal(usage.stderr, '');
});

test('install uses the current root and accepts only common flags', () => {
  const root = resolve('client');
  assert.deepEqual(parseArguments(['install', '--json'], root), {
    action: 'execute',
    command: 'install',
    json: true,
    options: { repoRoot: root },
  });
});
