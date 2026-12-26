import assert from 'node:assert/strict';
import { cpSync, globSync } from 'node:fs';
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
    import assert from 'node:assert/strict';
    import child from 'node:child_process';
    import { EventEmitter } from 'node:events';
    import { syncBuiltinESMExports } from 'node:module';
    import os from 'node:os';
    os.availableParallelism = () => Number(process.env.CPUS ?? 2);
    let active = 0, peak = 0;
    const checked = [];
    child.spawn = (file, args, options) => {
      assert.equal(file, process.execPath);
      assert.equal(args[0], '--check');
      assert.equal(options.stdio, 'inherit');
      const processMock = new EventEmitter();
      peak = Math.max(peak, ++active);
      setImmediate(() => {
        active--;
        checked.push(args[1]);
        processMock.emit('close', args[1] === process.env.FAIL ? 9 : 0);
      });
      return processMock;
    };
    child.execFileSync = (file, args) => {
      if(args[0] === 'dev:check-format' && process.env.CPUS)
        console.error(JSON.stringify({ peak, active, checked }));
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
  const [major, minor, patch] = process.versions.node.split('.').map(Number);
  write('.nvmrc', [major, minor, patch + 1].join('.') + '\n');
  const mismatch = check();
  assert.equal(mismatch.status, 1);
  assert.equal(mismatch.stdout, '');
  assert.match(mismatch.stderr, /pinned Node version in \.nvmrc/u);
  write('.nvmrc', process.versions.node + '\n');
  const files = globSync(['src/utils/**/*.mjs', 'scripts/**/*.mjs'], {
    cwd: root,
  }).sort();
  for (const [CPUS, limit] of [
    ['2', 2],
    ['8', 4],
  ]) {
    const ok = check({ CPUS });
    assert.equal(ok.status, 0, ok.stderr);
    const { peak, active, checked } = JSON.parse(ok.stderr);
    assert.equal(peak, limit);
    assert.equal(active, 0);
    assert.deepEqual(checked.sort(), files);
    assert.deepEqual(ok.stdout.trim().split('\n'), [
      'pnpm dev:check-format',
      'pnpm dev:test',
      'resources',
    ]);
  }
  const syntax = check({ FAIL: 'src/utils/candidate.mjs' });
  assert.equal(syntax.status, 9, syntax.stderr);
  assert.match(
    syntax.stderr,
    /Syntax check failed for src\/utils\/candidate\.mjs/u,
  );
  assert.equal(syntax.stdout, '');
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
