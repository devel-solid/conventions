import assert from 'node:assert/strict';
import test from 'node:test';
import { cpSync, existsSync, readFileSync, symlinkSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';

test('build refuses an aliased output before deleting or assembling files', (t) => {
  const { root, run } = fixture(t);
  symlinkSync(root + '/src', root + '/dist');
  assert.match(run('dev:build').stderr, /must not use an alias/);
  assert.ok(existsSync(root + '/src/helpers/product.mjs'));
});

test('dogfood builds then installs once including index synchronization', (t) => {
  const { run } = fixture(t);
  const commands = {
    'pnpm run dev:build': 0,
    [process.execPath + ' dist/cli.js install --repo-root .']: 0,
  };
  const result = run('dev:dogfood', [], { commands });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split('\n'), Object.keys(commands));
});

test('build keeps the canonical template bytes and generated skill destinations', (t) => {
  const { root, run } = fixture(t);
  const result = run('dev:build');
  assert.equal(result.status, 0, result.stderr);
  for (const template of [
    'conventions/conventions-cli.md',
    'conventions/conventions-usage.md',
  ])
    assert.deepEqual(
      readFileSync(root + '/dist/assets/' + template),
      readFileSync(root + '/src/templates/' + template),
    );
  assert.ok(
    existsSync(
      root + '/dist/assets/skills/conventions-build/scripts/lib/index.mjs',
    ),
  );
  assert.ok(!existsSync(root + '/dist/assets/templates'));
});

test('the resource check reports missing skills and index without repairing them', (t) => {
  const { root, run, write } = fixture(t);
  for (const file of ['README.md', 'LICENSE']) cpSync(file, root + '/' + file);
  write(
    'conventions/rules/testing/example.md',
    '---\ntrigger: [Read when testing.]\n---\n# Example\n\nVerify tests.\n',
  );
  const result = run('dev:check-resources');
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Managed resources differ/);
  assert.match(result.stderr, /Generated index differs/);
  const [install, sync] = result.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.equal(install.command, 'install');
  assert.ok(
    install.changes.some(({ path }) => path.startsWith('.agents/skills/')),
  );
  assert.equal(sync.command, 'sync');
  assert.deepEqual(
    sync.changes.map(({ path }) => path),
    ['AGENTS.md'],
  );
  for (const file of ['.agents', 'AGENTS.md', 'conventions/rules/conventions'])
    assert.ok(!existsSync(root + '/' + file));
});

test('project findings during resource verification remain visible without creating defaults on reinstall', (t) => {
  const { root, run, write } = fixture(t);
  for (const file of ['README.md', 'LICENSE']) cpSync(file, root + '/' + file);
  write(
    '.agents/skills/conventions-build/SKILL.md',
    '---\nname: conventions-build\nmetadata:\n  generatedBy: "@devel-solid/conventions"\n  generatorVersion: 2.1.0\n---\n',
  );
  const result = run('dev:check-resources');
  assert.equal(result.status, 1, result.stderr + result.stdout);
  assert.match(result.stderr, /Project health findings remain/);
  const install = JSON.parse(result.stdout.split('\n')[0]);
  assert.ok(install.diagnostics.some(({ code }) => code === 'DEFAULT_MISSING'));
  assert.ok(
    !install.changes.some(({ path }) =>
      path.startsWith('conventions/rules/conventions/'),
    ),
  );
  assert.ok(!existsSync(root + '/conventions'));
});
