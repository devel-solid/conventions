import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { render } from '../../helpers/operations.mjs';
const cases = new URL(
  '../../../skills/conventions-write/references/cases/',
  import.meta.url,
);

test('complete corrected teaching conventions have valid independent discovery entries', () => {
  const entries = readdirSync(cases, { withFileTypes: true }).filter((e) =>
    e.isDirectory(),
  );
  assert.equal(entries.length, 16);
  for (const entry of entries) {
    const directory = new URL(`${entry.name}/corrected/`, cases);
    const conventions = readdirSync(directory)
      .filter((name) => name.endsWith('.md'))
      .map((name) => ({
        path: `.conventions/${name}`,
        text: readFileSync(new URL(name, directory), 'utf8'),
      }));
    assert.ok(conventions.length, entry.name);
    const index = render(conventions);
    for (const convention of conventions)
      assert.ok(
        index.includes(`File: \`${convention.path}\``),
        `${entry.name}: ${convention.path}`,
      );
    // These fixtures establish structural validity, not semantic responsibility.
    // The authored analyses explain why a particular decision stays or splits.
  }
});
