import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unlinkSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';
import { PRODUCT_SKILLS } from '../../../../src/cli/helpers/product.mjs';

test('test discovery requires each suite and runs only authored tests once', (t) => {
  const { run, write } = fixture(t);
  const files = [
    'src/tests/cli/cli.test.mjs',
    'src/tests/cli/commands/install.test.mjs',
    'src/tests/cli/helpers/io.test.mjs',
    'scripts/tests/run.test.mjs',
    'scripts/tests/commands/dev/build.test.mjs',
    'scripts/tests/helpers/run.test.mjs',
    ...PRODUCT_SKILLS.map(
      (name) => 'src/tests/skills/' + name + '/examples.test.mjs',
    ),
  ];
  function reject(...locations) {
    const result = run('dev:test');
    assert.equal(result.status, 1);
    for (const location of locations)
      assert.ok(result.stderr.includes(location), result.stderr);
  }
  for (const dir of [
    'dist/assets/skills/conventions-build',
    '.agents/skills/conventions-write',
    '.agents/skills/unrelated',
  ])
    write(dir + '/scripts/tests/copy.test.mjs', "throw Error('generated')");
  for (const name of PRODUCT_SKILLS)
    write('src/tests/skills/' + name + '/helper.mjs', '');
  reject(
    'src/tests/cli/commands/',
    'src/tests/cli/helpers/',
    'scripts/tests/commands/',
    'scripts/tests/helpers/',
    ...PRODUCT_SKILLS.map((name) => 'src/tests/skills/' + name + '/'),
  );
  const add = (file) => write(file, `console.log('ran ${file}')`);
  for (const file of files.slice(1)) add(file);
  reject(files[0]);
  add(files[0]);
  const result = run('dev:test');
  assert.equal(result.status, 0, result.stderr + result.stdout);
  for (const file of files)
    assert.equal(result.stdout.split('ran ' + file).length, 2, result.stdout);
  write(files.at(-1), "throw Error('unit failed')");
  const failure = run('dev:test');
  assert.equal(failure.status, 1);
  assert.match(failure.stdout, /unit failed/);
  for (const path of [
    'src/tests/commands',
    'src/tests/helpers',
    'src/tests/cli',
    'src/tests/skills/unknown',
    'src/tests/engine',
    'scripts/tests',
  ]) {
    const misplaced = write(path + '/old.test.mjs', '');
    reject('Misplaced test file: ' + path);
    unlinkSync(misplaced);
  }
  write('tests/old.test.mjs', '');
  reject('Misplaced test directory: tests');
});
