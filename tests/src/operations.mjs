import assert from 'node:assert/strict';
import { join } from 'node:path';
export { memory } from './utils/memory.mjs';
export { INDEX_HEADER } from '../../src/utils/sync.mjs';
export { validateConvention } from '../../src/utils/validate.mjs';
export { parseMarkdown } from '../../src/utils/markdown.mjs';
import { validate, sync } from '../../src/utils/runtime.mjs';
import { render as renderIndex } from '../../src/utils/sync.mjs';
import { validateConventions } from '../../src/utils/validate.mjs';

export const render = (conventions) =>
  renderIndex(validateConventions(conventions));
export const bytes = (text) => new TextEncoder().encode(text);
export const convention = (
  title = 'Testing',
  trigger = 'Read before testing.',
) => `---\ntrigger:\n  - ${trigger}\n---\n\n# ${title}\n\nKeep useful rules.\n`;
export const skill = (name, extra = '') =>
  bytes(
    `---\nname: ${name}\ndescription: A useful skill.\n${extra}---\n\n# Procedure\n`,
  );
export async function run(fs, command = 'sync', options = {}, expected = 0) {
  const before = fs.writes.length;
  const operation = { validate, sync }[command];
  const { result, exitCode } = operation(
    { repoRoot: fs.root, ...options },
    { io: fs.io },
  );
  assert.equal(exitCode, expected, JSON.stringify(result));
  if (
    command === 'validate' ||
    options.dryRun ||
    options.check ||
    (expected === 2 && !options.fix)
  )
    assert.equal(fs.writes.length, before);
  return result;
}

export async function blocked(fs, command, code, options) {
  const {
    diagnostics: [error],
  } = await run(fs, command, options, 2);
  if (code) assert.equal(error.code, code);
  return error;
}

export function assertFiles(fs, files) {
  for (const [path, value] of Object.entries(files))
    assert.deepEqual(
      fs.io.read(join(fs.root, path)),
      typeof value === 'string' ? bytes(value) : value,
      path,
    );
}

export function validationModes() {
  return [
    ['validate'],
    ['sync', { dryRun: true }],
    ['sync', { check: true }],
    ['sync'],
  ];
}

export function reviewFixture() {
  const path = 'conventions/rules/testing/test-focus.md';
  const body = '\n# Test focus\n\nTest one observable behavior at a time.\n';
  const hash = '0123456789abcdef'.repeat(4);
  const document = (metadata = '') =>
    `---\ntrigger:\n  - Read when defining test cases.\n${metadata}---\n${body}`;
  const marked = document(`reviewedHash: '${hash}'\n`);
  const identity = 'defaultConvention: conventions-cli\n';
  return { path, hash, document, marked, identity };
}
