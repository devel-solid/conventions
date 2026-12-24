import { validateConvention } from '../../../cli/commands/validate.mjs';
import { memory } from '../../cli/helpers/memory.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { frontmatter, parseMarkdown } from '../../../cli/helpers/markdown.mjs';
import {
  reviewHash,
  selectConventions,
} from '../../../templates/skills/conventions-optimize/scripts/review-conventions.mjs';

const text = readFileSync(
  new URL(
    '../../../templates/skills/conventions-optimize/references/review-filter-examples.md',
    import.meta.url,
  ),
  'utf8',
);
const examples = parseMarkdown(text)
  .children.filter((node) => node.type === 'code' && node.lang === 'markdown')
  .map((node) => node.value + '\n');

test('the complete before/after review example carries the real matching fingerprint', () => {
  const path = 'conventions/rules/testing/fixture-independence.md';
  const [before, after] = examples;
  const receipt = frontmatter(after, path).fields;
  assert.equal(reviewHash(before, path), reviewHash(after, path));
  assert.equal(receipt.reviewedHash, reviewHash(after, path));
  assert.deepEqual(Object.keys(receipt).sort(), ['reviewedHash', 'trigger']);
});

test('worked documentation receipts match their exact example path and content', () => {
  const paths = new Map([
    [
      'Fixture independence',
      'conventions/rules/testing/fixture-independence.md',
    ],
    ['Job retries', 'conventions/rules/jobs/job-retries.md'],
  ]);
  const fixtures = {};
  for (const text of examples) {
    const header = frontmatter(text, 'example');
    if (!header?.fields.reviewedHash) continue;
    const title = validateConvention(text, 'example').title;
    const file = paths.get(title);
    assert.ok(file, title);
    assert.equal(reviewHash(text, file), header.fields.reviewedHash);
    fixtures[file] = text;
  }
  const state = memory(fixtures);
  const response = selectConventions(
    { repoRoot: state.root },
    { io: state.io },
  );
  assert.equal(response.exitCode, 0);
  assert.deepEqual(
    new Set(response.result.skipped.map((entry) => entry.path)),
    new Set(paths.values()),
  );
  assert.equal(state.writes.length, 0);
});
