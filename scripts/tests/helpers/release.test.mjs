import { test } from 'node:test';
import assert from 'node:assert/strict';
import { increases, requireUnused } from '../../helpers/release.mjs';
test('version comparison distinguishes numeric advances, equality and regressions', () => {
  for (const [before, after] of [
    ['1.0.9', '1.0.10'],
    ['1.9.12', '1.10.0'],
    ['1.99.99', '2.0.0'],
  ]) {
    assert.equal(increases(before, after), true);
    assert.equal(increases(after, after), false);
    assert.throws(() => increases(after, before), /regression/);
  }
  for (const invalid of [
    null,
    1,
    '',
    '1.02.3',
    '1.2',
    '1.0.0-beta',
    'v1.2.3',
    '9007199254740992.0.0',
  ]) {
    assert.throws(() => increases(invalid, '1.2.3'));
    assert.throws(() => increases('1.2.3', invalid));
  }
});

const registry = {
  name: '@devel-solid/conventions',
  'dist-tags': { latest: '1.0.9' },
  versions: { '1.0.9': {}, '1.1.0': {} },
};
test('a new version must be free on GitHub and npm and newer than latest', () => {
  requireUnused('1.0.10', registry, false);
  assert.throws(() => requireUnused('1.0.10', registry, true), /Occupied/);
  assert.throws(() => requireUnused('1.1.0', registry, false), /Occupied/);
  assert.throws(() => requireUnused('1.0.8', registry, false), /regression/);
  assert.throws(() => requireUnused('1.0.10', {}, false));
});
