import assert from 'node:assert/strict';
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fixture, getWorkspace } from '../fixture.mjs';

test('the shared check runs the source suite once and honors failures without refreshing resources', (t) => {
  const { root, write, run } = fixture(t);
  cpSync(join(getWorkspace(), 'src'), join(root, 'src'), { recursive: true });
  write('pnpm-lock.yaml', 'importers: {".": {}}');
  write(
    '.github/workflows/mock.yml',
    'jobs: {check: {steps: [{run: pnpm dev:check}]}}',
  );
  write('.agents/skills/conventions-publish/SKILL.md', '`pnpm release:start`');
  for (const skill of ['conventions-write', 'conventions-optimize'])
    write(
      'tests/src/skills/' + skill + '/resources.test.mjs',
      '// Resource test: mock',
    );
  write(
    'src/utils/candidate.mjs',
    'export function validate(){return {candidate:{}}}',
  );
  write(
    'src/utils/assembly.mjs',
    'export function assembleResources(){return {}}',
  );
  write(
    'scripts/utils/check-resources.mjs',
    'export function checkResources(){console.log("resources"); return 0}',
  );
  // Intercept external operations, in particular the test runner, before any can start.
  const mock = write(
    'mock.mjs',
    `
    import child from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    child.execFileSync = (file, args) => {
      if(file === process.execPath && args[0] === '--check') return;
      console.log([file === process.execPath ? 'node' : file,...args].join(' '));
      if(args[0]===process.env.FAIL) throw Object.assign(new Error('child failed'),{status:7});
    };
    syncBuiltinESMExports();
  `,
  );
  const check = (env) => run('dev:check', [], { mock, env });
  const usage = run('dev:check', ['extra'], { mock });
  assert.equal(usage.status, 2);
  assert.equal(usage.stdout, '');
  assert.match(usage.stderr, /no positional arguments/);
  const ok = check();
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(ok.stdout.trim().split('\n'), [
    'pnpm dev:check-format',
    'pnpm dev:test',
    'resources',
  ]);
  for (const FAIL of ['dev:check-format', 'dev:test']) {
    const failed = check({ FAIL });
    assert.equal(failed.status, 7, failed.stderr);
    assert.match(failed.stderr, /child failed/);
    assert.equal(
      failed.stdout.trim(),
      FAIL === 'dev:test'
        ? 'pnpm dev:check-format\npnpm dev:test'
        : 'pnpm dev:check-format',
    );
  }
  write(
    '.agents/skills/conventions-publish/SKILL.md',
    '~~~sh\npnpm release:missing\n~~~',
  );
  const example = check();
  assert.match(
    example.stderr,
    /SKILL.md calls invalid command release:missing/,
  );
  assert.equal(example.stdout, '');
  write(
    '.github/actions/setup/action.yml',
    'runs: {steps: [{run: pnpm dev:unknown}]}',
  );
  const invalid = check();
  assert.match(invalid.stderr, /action.yml calls invalid command dev:unknown/);
  assert.equal(invalid.stdout, '');
});
