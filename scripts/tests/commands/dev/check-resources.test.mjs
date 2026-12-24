import assert from 'node:assert/strict';
import test from 'node:test';
import { cpSync, existsSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';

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
