import assert from 'node:assert/strict';
import test from 'node:test';
import { cpSync, existsSync, symlinkSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';

test('build refuses an aliased output before deleting or assembling files', (t) => {
  const { root, run } = fixture(t);
  symlinkSync(root + '/src', root + '/dist');
  assert.match(run('dev:build').stderr, /must not use an alias/);
  assert.ok(existsSync(root + '/src/helpers/product.mjs'));
});

test('dogfood builds before installing and synchronizing through checkout tools', (t) => {
  const { run } = fixture(t);
  const commands = {
    'pnpm run dev:build': 0,
    [process.execPath + ' dist/cli.js install --repo-root .']: 0,
    [process.execPath +
    ' .agents/skills/conventions-build/scripts/build-agents.mjs sync --repo-root .']:
      0,
  };
  const result = run('dev:dogfood', [], { commands });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split('\n'), Object.keys(commands));
});

test('the resource check reports missing skills and index without repairing them', (t) => {
  const { root, run, write } = fixture(t);
  for (const file of ['skills', 'README.md', 'LICENSE'])
    cpSync(file, root + '/' + file, { recursive: true });
  write(
    '.conventions/example.md',
    '---\ntrigger: [Read when testing.]\n---\n# Example\n\nVerify tests.\n',
  );
  const result = run('dev:check-resources');
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Managed resources differ/);
  assert.match(result.stderr, /Generated index differs/);
  assert.ok(!existsSync(root + '/.agents') && !existsSync(root + '/AGENTS.md'));
});
