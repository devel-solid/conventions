import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { frontmatter, parseMarkdown } from '../../../../src/markdown.mjs';
import { reviewHash } from '../../../../skills/conventions-optimize/scripts/review-conventions.mjs';

test('the complete before/after review example carries the real matching fingerprint', () => {
  const text = readFileSync(
    new URL(
      '../../../../skills/conventions-optimize/references/review-filter-examples.md',
      import.meta.url,
    ),
    'utf8',
  );
  const examples = parseMarkdown(text).children.filter(
    (node) => node.type === 'code' && node.lang === 'markdown',
  );
  const path = '.conventions/fixture-independence.md';
  const before = examples[0].value + '\n';
  const after = examples[1].value + '\n';
  const receipt = frontmatter(after, path).fields;
  assert.equal(reviewHash(before, path), reviewHash(after, path));
  assert.equal(receipt.reviewedHash, reviewHash(after, path));
  assert.deepEqual(Object.keys(receipt).sort(), ['reviewedHash', 'trigger']);
});
