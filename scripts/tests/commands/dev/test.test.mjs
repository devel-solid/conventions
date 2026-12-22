import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../../fixture.mjs';
import { PRODUCT_SKILLS } from '../../../../src/helpers/product.mjs';

test('test discovery requires each suite and runs only authored tests once', (t) => {
  const { run, write } = fixture(t);
  const roots = [
    'src/tests/cli',
    'src/tests/commands',
    'src/tests/helpers',
    'scripts/tests/commands/dev',
    'scripts/tests/helpers',
    ...PRODUCT_SKILLS.map((name) => 'src/tests/skills/' + name),
  ];
  function reject(location) {
    const result = run('dev:test');
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(location), result.stderr);
  }
  for (const dir of [
    'dist/assets/skills/conventions-build',
    '.agents/skills/conventions-write',
    '.agents/skills/unrelated',
  ])
    write(dir + '/scripts/tests/copy.test.mjs', "throw Error('generated')");
  for (const path of roots) {
    if (path.startsWith('src/tests/skills/')) {
      reject(path);
      write(path + '/helper.mjs', '');
      reject(path);
    }
    write(path + '/unit.test.mjs', `console.log('ran ${path}')`);
  }
  const result = run('dev:test');
  assert.equal(result.status, 0, result.stderr + result.stdout);
  for (const path of roots)
    assert.equal(result.stdout.split('ran ' + path).length, 2, result.stdout);
  write(roots.at(-1) + '/unit.test.mjs', "throw Error('unit failed')");
  const failure = run('dev:test');
  assert.equal(failure.status, 1);
  assert.match(failure.stdout, /unit failed/);
  for (const path of ['src/tests/skills/unknown', 'src/tests/engine']) {
    write(path + '/old.test.mjs', '');
    reject('Misplaced test file: ' + path);
  }
  write('tests/old.test.mjs', '');
  reject('Misplaced test directory: tests');
});
