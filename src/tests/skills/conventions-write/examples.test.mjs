import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { parseMarkdown } from '../../../cli/helpers/markdown.mjs';
import { render } from '../../cli/helpers/operations.mjs';

test('writing cases include complete originals and discoverable corrections', () => {
  const cases = 'src/templates/skills/conventions-write/references/cases';
  const files = readdirSync(cases);
  assert.equal(files.length, 16);
  const corrections = files.flatMap((file) => {
    const text = readFileSync(cases + '/' + file, 'utf8');
    const [before, ...after] = parseMarkdown(text).children.filter(
      (node) => node.type === 'code' && node.lang === 'markdown',
    );
    assert.match(before.meta, /^inadequate\/.+\.md$/, file);
    assert.ok(after.length, file);
    const last = after.at(-1).position.start.offset;
    const fence = text.slice(last, text.indexOf('markdown', last));
    assert.ok(text.endsWith('\n' + fence + '\n'), file);
    return after.map(({ meta, value }) => {
      assert.match(meta, /^corrected\/.+\.md$/, file);
      return {
        path: meta.replace('corrected/', 'conventions/rules/examples/'),
        text: value + '\n',
      };
    });
  });
  assert.equal(corrections.length, 19);
  const index = render(corrections);
  for (const { path } of corrections)
    assert.ok(index.includes(`File: \`${path}\``), path);
});
