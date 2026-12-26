import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { helpText, parseArguments, runCli } from '../../src/cli.mjs';

const change = (status = 'pending') => ({
  action: 'update',
  path: '.agents/skills/conventions-write/SKILL.md',
  status,
});
function commandResult(exitCode = 0, changes = [change()]) {
  return {
    exitCode,
    result: {
      schemaVersion: 1,
      command: 'install',
      ok: exitCode === 0,
      changes,
      diagnostics: [],
    },
  };
}

test('dispatch forwards root and read-only install preview', async () => {
  const calls = [];
  const expected = commandResult();
  expected.result.health = { exitCode: 0, projected: true };
  const response = await runCli(
    ['--repo-root', 'client', 'install', '--dry-run', '--json'],
    {
      cwd: resolve('workspace'),
      dispatch: async (...args) => {
        calls.push(args);
        return expected;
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
  assert.deepEqual(document, expected.result);
  const preview = await runCli(['install', '--dry-run'], {
    dispatch: async () => expected,
  });
  assert.equal(
    preview.stdout,
    'Preview only. No files written.\npending update: .agents/skills/conventions-write/SKILL.md\nProjected health: healthy.\n',
  );
  assert.equal(preview.stderr, '');
});

test('unknown, private, misplaced, duplicate, and incompatible options never dispatch', async () => {
  const invalid = [
    [],
    ['unknown'],
    ['validate'],
    ['sync'],
    ['install', '--unknown'],
    ['install', '--fix'],
    ['doctor', '--dry-run'],
    ['doctor', '--fix', '--fix'],
    ['doctor', '--fix=true'],
    ['doctor', '--check'],
    ['doctor', 'install'],
    ['doctor', '--repo-root='],
    ['--help', '--fix'],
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
      dispatch: async () => {
        dispatched = true;
        throw new Error('Unexpected dispatch');
      },
    });
    assert.equal(response.exitCode, 2, args.join(' '));
    assert.equal(dispatched, false, args.join(' '));
    assert.match(response.stderr || response.stdout, /USAGE/);
  }
});

test('source help and version use the package version by default', async () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal((await runCli(['--version'])).stdout, version + '\n');
  assert.equal((await runCli(['--help'])).stdout, helpText(version));
});

test('help and standalone version use no runtime or project writes', async () => {
  const dependencies = {
    version: '0.1.0',
    defaults: [
      { path: 'rules/conventions/conventions-cli.md' },
      { path: 'rules/conventions/conventions-usage.md' },
    ],
    dispatch: async () => {
      throw new Error('Help must not dispatch');
    },
  };
  assert.deepEqual(await runCli(['--version'], dependencies), {
    exitCode: 0,
    stdout: '0.1.0\n',
    stderr: '',
  });
  for (const args of [
    ['--help'],
    ['install', '--help'],
    ['doctor', '--help'],
  ]) {
    const response = await runCli(args, dependencies);
    assert.equal(response.exitCode, 0);
    assert.match(response.stdout, /conventions 0\.1\.0/);
    assert.match(response.stdout, /pnpm exec conventions install/);
    assert.match(response.stdout, /pnpm exec conventions doctor/);
    assert.match(response.stdout, /conventions-optimize/);
    assert.match(response.stdout, /conventions-write/);
    assert.deepEqual(
      [...response.stdout.matchAll(/^  pnpm exec conventions (\S+)/gm)].map(
        (match) => match[1],
      ),
      ['install', 'doctor', '--help', '--version'],
    );
    assert.match(response.stdout, /AGENTS\.md once after authorized edits/);
    assert.match(response.stdout, /--fix \[--dry-run\]/);
    assert.ok(
      response.stdout.includes('conventions/rules/<topic>/<unique-name>.md'),
    );
    assert.match(response.stdout, /unique across all topics/);
    assert.ok(response.stdout.includes('conventions/rules/conventions/'));
    assert.ok(response.stdout.includes('conventions-cli.md'));
    assert.ok(response.stdout.includes('conventions-usage.md'));
    assert.match(response.stdout, /1 for warnings/);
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
  assert.match(helpText('0.1.0'), /handwritten or foreign AGENTS.md/);
});

test('JSON preserves blocking installation failures in one document', async () => {
  for (const exitCode of [2, 3]) {
    const expected = commandResult(exitCode);
    expected.result.diagnostics.push({
      severity: 'error',
      code: 'FAILURE',
      message: 'Blocked.',
    });
    const response = await runCli(['install', '--json'], {
      dispatch: async () => expected,
    });
    assert.equal(response.exitCode, exitCode);
    assert.equal(response.stderr, '');
    assert.deepEqual(JSON.parse(response.stdout), expected.result);
    assert.equal(response.stdout.trimEnd().split('\n').length, 1);
  }
});

test('partial failures retain completed and pending effects without claiming success', async () => {
  const failed = commandResult(3, [change('completed'), change()]);
  failed.result.diagnostics.push({
    code: 'OPERATION_FAILED',
    message: 'Repeat install to finish.',
  });
  const response = await runCli(['install'], { dispatch: async () => failed });
  assert.equal(response.exitCode, 3);
  assert.match(response.stdout, /completed update: \.agents\/skills/);
  assert.match(response.stdout, /pending update: \.agents\/skills/);
  assert.match(response.stderr, /Repeat install/);
  assert.doesNotMatch(response.stdout, /Everything is up to date/);
});

test('unexpected boundary exceptions become operational results and usage remains JSON', async () => {
  const response = await runCli(['install', '--json'], {
    dispatch: async () => {
      throw new Error('Read failed.');
    },
  });
  assert.equal(response.exitCode, 3);
  assert.equal(response.stderr, '');
  assert.deepEqual(JSON.parse(response.stdout).diagnostics, [
    { severity: 'error', code: 'OPERATION_FAILED', message: 'Read failed.' },
  ]);
  const usage = await runCli(['install', '--unknown', '--json']);
  assert.equal(usage.exitCode, 2);
  assert.equal(JSON.parse(usage.stdout).diagnostics[0].code, 'USAGE');
  assert.equal(usage.stderr, '');
});

test('doctor forwards the selected root and only requested repair options', async () => {
  const cwd = resolve('workspace');
  for (const [flags, options] of [
    [[], {}],
    [['--fix'], { fix: true }],
    [['--fix', '--dry-run'], { fix: true, dryRun: true }],
  ]) {
    const calls = [];
    const response = await runCli(
      ['doctor', '--repo-root', 'client', ...flags],
      {
        cwd,
        dispatch: async (...args) => {
          calls.push(args);
          return commandResult(0, []);
        },
      },
    );
    assert.equal(response.exitCode, 0);
    assert.deepEqual(calls, [
      ['doctor', { repoRoot: resolve(cwd, 'client'), ...options }],
    ]);
  }
  const invalid = await runCli([
    '--repo-root',
    'install',
    'doctor',
    '--dry-run',
    '--json',
  ]);
  assert.equal(invalid.exitCode, 2);
  const usage = JSON.parse(invalid.stdout);
  assert.equal(usage.command, 'doctor');
  assert.match(usage.diagnostics[0].message, /doctor --fix/);
});

const missing = {
  severity: 'warning',
  code: 'DEFAULT_MISSING',
  path: 'conventions/rules/conventions/conventions-cli.md',
  message: 'Run pnpm exec conventions doctor --fix.',
};
const invalid = {
  severity: 'error',
  code: 'SOURCE_TRIGGER',
  path: 'conventions/rules/testing/custom.md',
  message: 'Provide reading conditions.',
};

test('healthy and unhealthy reports distinguish operation success from findings', async () => {
  for (const [command, status, diagnostics] of [
    ['doctor', 0, []],
    ['doctor', 1, [missing]],
    ['doctor', 2, [missing, invalid]],
    [
      'doctor',
      3,
      [{ severity: 'error', code: 'IO_FAILURE', message: 'Cannot read.' }],
    ],
    ['install', 1, [missing]],
    ['install', 2, [missing, invalid]],
  ]) {
    const exitCode = command === 'install' ? 0 : status;
    const result = {
      ...commandResult(exitCode, []).result,
      command,
      diagnostics,
      health: { exitCode: status, projected: false },
    };
    const dispatch = async () => ({ exitCode, result });
    const json = await runCli([command, '--json'], { dispatch });
    assert.equal(json.exitCode, exitCode);
    assert.equal(json.stderr, '');
    assert.deepEqual(JSON.parse(json.stdout), result);
    const response = await runCli([command], { dispatch });
    assert.equal(response.exitCode, exitCode);
    assert.match(response.stdout, /Project health/);
    if (status) assert.doesNotMatch(response.stdout, /up to date|healthy/);
    else assert.match(response.stdout, /healthy/);
    for (const finding of diagnostics) {
      for (const field of Object.values(finding))
        assert.ok(response.stderr.includes(field));
    }
  }
});

test('repair preview distinguishes current and projected findings', async () => {
  const expected = commandResult(2);
  Object.assign(expected.result, {
    command: 'doctor',
    health: { exitCode: 2, projected: true },
    initialDiagnostics: [missing, invalid],
    diagnostics: [invalid],
  });
  const dispatch = async () => expected;
  const args = ['doctor', '--fix', '--dry-run'];
  const human = await runCli(args, { dispatch });
  assert.match(human.stdout, /No files written/);
  assert.match(human.stdout, /Projected health: errors/);
  assert.match(
    human.stderr,
    /Current findings.*DEFAULT_MISSING.*Remaining findings.*SOURCE_TRIGGER/s,
  );
  assert.equal(human.stderr.match(/DEFAULT_MISSING/g).length, 1);
  const json = await runCli([...args, '--json'], { dispatch });
  assert.deepEqual(JSON.parse(json.stdout), expected.result);
  assert.equal(json.stderr, '');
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
