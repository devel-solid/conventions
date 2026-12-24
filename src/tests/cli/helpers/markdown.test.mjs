import assert from 'node:assert/strict';
import test from 'node:test';
import { frontmatter, decode } from '../../../cli/helpers/markdown.mjs';

test('generic YAML rejects duplicate keys, aliases and explicit tags', () => {
  for (const text of [
    '[]',
    'a: 1\na: 2',
    'a: &a {b: 1}\nb: *a',
    'a: !!str text',
  ])
    assert.throws(() => frontmatter('---\n' + text + '\n---\n', 'test'));
});

test('decoding rejects invalid UTF-8 bytes', () => {
  assert.throws(() => decode(new Uint8Array([0xff]), 'invalid'));
});
