import assert from 'node:assert/strict';
import test from 'node:test';
import { isTestPath } from '../../../src/utils/index.mjs';

test('test files and fixture directories are recognized at any depth', () => {
  for (const path of [
    'test/data.json',
    'tests/sample.mjs',
    'src/__tests__/sample.mjs',
    'src/fixture/data.json',
    'src/FIXTURES/data.json',
    'src/example.test.js',
    'example.spec.mjs',
    'example.TEST.cjs',
  ])
    assert.equal(isTestPath(path), true, path);
  for (const path of [
    'testing/sample.mjs',
    'src/contest/sample.mjs',
    'src/fixture.mjs',
    'example.spec.mjs.map',
    'src/index.mjs',
  ])
    assert.equal(isTestPath(path), false, path);
});
