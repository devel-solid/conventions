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
    'jobs: {check: {steps: [{run: pnpm tools repository check}]}}',
  );
  write(
    '.agents/skills/conventions-publish/SKILL.md',
    '`pnpm tools publish start`',
  );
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
    'src/utils/check-resources.mjs',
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
      if(args[0]==='--test' && process.env.FAIL) throw new Error('suite failed');
    };
    syncBuiltinESMExports();
  `,
  );
  const check = (env) => run('tools', ['repository', 'check'], { mock, env });
  const ok = check();
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(ok.stdout.trim().split('\n'), [
    'prettier --check .',
    'node --test tests/**/*.test.mjs',
    'resources',
  ]);
  const failed = check({ FAIL: 'true' });
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /suite failed/);
  assert.doesNotMatch(failed.stdout, /resources/);
});
