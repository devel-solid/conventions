import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getProductSkills,
  getSkillSupport,
} from '../../../src/utils/support.mjs';

test('each caller owns its skill names and nested support lists', () => {
  const names = getProductSkills();
  const support = getSkillSupport();
  const expected = structuredClone(support);
  assert.deepEqual(names, Object.keys(expected));
  const id = names.pop();
  support[id].push('unexpected.mjs');
  delete support[names[0]];
  assert.deepEqual(getProductSkills(), Object.keys(expected));
  assert.deepEqual(getSkillSupport(), expected);
});
