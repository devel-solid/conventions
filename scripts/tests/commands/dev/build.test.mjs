import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync, symlinkSync, unlinkSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';

test('build refuses an aliased output before deleting or assembling files', (t) => {
  const { root, run } = fixture(t);
  symlinkSync(root + '/src', root + '/dist');
  assert.match(run('dev:build').stderr, /must not use an alias/);
  assert.ok(existsSync(root + '/src/cli/helpers/product.mjs'));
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

test('built help and version use the package manifest without the engine', (t) => {
  const { root, run, write } = fixture(t);
  const pkg = JSON.parse(readFileSync(root + '/package.json', 'utf8'));
  assert.equal(pkg.bin.conventions, 'dist/cli.js');
  pkg.version = '9.8.7';
  write('package.json', JSON.stringify(pkg));
  const build = run('dev:build');
  assert.equal(build.status, 0, build.stderr);
  unlinkSync(root + '/' + pkg.imports['#engine']);
  write(
    'scripts/commands/dev/check-resources.mjs',
    `import { runCli } from '../../../dist/cli.js';
     console.log(JSON.stringify(await runCli(['--version'])));
     console.log(JSON.stringify(await runCli(['--help'])));`,
  );
  const probe = run('dev:check-resources');
  assert.equal(probe.status, 0, probe.stderr);
  const [version, help] = probe.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.deepEqual(version, {
    exitCode: 0,
    stdout: pkg.version + '\n',
    stderr: '',
  });
  assert.equal(help.exitCode, 0);
  assert.ok(help.stdout.startsWith('conventions ' + pkg.version + ' '));
});
