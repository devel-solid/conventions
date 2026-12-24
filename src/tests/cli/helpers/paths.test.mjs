import assert from 'node:assert/strict';
import test from 'node:test';
import { relativePath, uniquePaths } from '../../../cli/helpers/paths.mjs';

test('relative paths reject escapes, control characters and aliases', () => {
  for (const path of [
    '',
    '/outside',
    '../escape',
    'a/../b',
    'a//b',
    './a',
    'a\nb',
    'a\0b',
  ])
    assert.throws(() => relativePath(path));
  for (const paths of [
    ['A.md', 'a.md'],
    ['a', 'a/b'],
    ['e\u0301.md', 'é.md'],
  ])
    assert.throws(() => uniquePaths(paths));
  assert.throws(
    () =>
      uniquePaths([
        'skills/review/Scripts/a.mjs',
        'skills/review/scripts/b.mjs',
      ]),
    /alias/,
  );
});
