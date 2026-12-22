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
    ...PRODUCT_SKILLS.map((name) => `skills/${name}/scripts/tests`),
  ];
  const last = roots.at(-1);
  function reject(location) {
    const result = run('dev:test');
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(location), result.stderr);
  }
  for (const path of roots.slice(0, -1))
    write(path + '/unit.test.mjs', `console.log('ran ${path}')`);
  reject(last);
  write(last + '/helper.mjs', '');
  reject(last);
  for (const dir of ['dist/assets/', '.agents/'])
    write(dir + last + '/copy.test.mjs', "throw Error('generated')");
  const file = last + '/unit.test.mjs';
  write(file, `console.log('ran ${last}')`);
  const result = run('dev:test');
  assert.equal(result.status, 0, result.stderr + result.stdout);
  for (const path of roots)
    assert.equal(result.stdout.split('ran ' + path).length, 2, result.stdout);
  write(file, "throw Error('unit failed')");
  const failure = run('dev:test');
  assert.equal(failure.status, 1);
  assert.match(failure.stdout, /unit failed/);
  for (const path of [
    `skills/${PRODUCT_SKILLS[0]}/tests`,
    'src/tests/engine',
    'tests',
  ]) {
    write(path + '/old.test.mjs', '');
    reject('Misplaced test directory: ' + path);
  }
});
