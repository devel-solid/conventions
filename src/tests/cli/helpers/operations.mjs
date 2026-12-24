import assert from 'node:assert/strict';
import { join } from 'node:path';
import {
  DISTRIBUTED_SUPPORT,
  PRODUCT_SKILLS,
} from '../../../cli/helpers/product.mjs';
import { execute } from '../../../cli/helpers/runtime.mjs';
import { render as renderIndex } from '../../../cli/commands/sync.mjs';
import { validateConventions } from '../../../cli/commands/validate.mjs';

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
export const resources = {
  conventions: {
    'conventions-cli.md': bytes(
      convention('Conventions CLI', 'Read before updating skills.').replace(
        'trigger:',
        'defaultConvention: conventions-cli\ntrigger:',
      ),
    ),
    'conventions-usage.md': bytes(
      convention(
        'Conventions usage',
        'Read before editing conventions.',
      ).replace('trigger:', 'defaultConvention: conventions-usage\ntrigger:'),
    ),
  },
  skills: Object.fromEntries(
    PRODUCT_SKILLS.map((id) => [
      id,
      {
        'SKILL.md': skill(
          id,
          'license: MIT\nmetadata:\n  generatedBy: "@devel-solid/conventions"\n  generatorVersion: "2.1.0"\n',
        ),
        'references/note.md': bytes('Own support.\n'),
        ...Object.fromEntries(
          DISTRIBUTED_SUPPORT[id].map((path) => [
            path,
            bytes('Operational support.\n'),
          ]),
        ),
      },
    ]),
  ),
};

export async function run(
  fs,
  command = 'sync',
  options = {},
  expected = 0,
  assets = resources,
) {
  const before = fs.writes.length;
  const { result, exitCode } = await execute(
    command,
    { repoRoot: fs.root, ...options },
    { io: fs.io, resources: assets },
  );
  assert.equal(exitCode, expected, JSON.stringify(result));
  if (
    command === 'validate' ||
    options.dryRun ||
    options.check ||
    (command === 'doctor' && !options.fix) ||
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

export const preview = { dryRun: true };
export const check = { check: true };
export const validationModes = [
  ['validate'],
  ['sync', preview],
  ['sync', check],
  ['sync'],
];

export const defaultRules = {
  path: 'conventions/rules/conventions/conventions-cli.md',
  template: resources.conventions['conventions-cli.md'],
  usage: 'conventions/rules/conventions/conventions-usage.md',
  usageTemplate: resources.conventions['conventions-usage.md'],
};

export const codes = (result) => result.diagnostics.map((item) => item.code);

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
