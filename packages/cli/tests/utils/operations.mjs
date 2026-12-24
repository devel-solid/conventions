import assert from 'node:assert/strict';
import {
  bytes,
  skill,
  convention,
} from '@devel-solid/conventions-utils/testing';
import { install } from '../../src/commands/install.mjs';
import { doctor } from '../../src/commands/doctor.mjs';
import { compose } from '../../src/utils/inventory.mjs';

export { bytes, skill, convention };
export { assertFiles } from '@devel-solid/conventions-utils/testing';

const support = {
  'conventions-write': ['references/writing-examples.md'],
  'conventions-build': ['scripts/build-agents.mjs'],
  'conventions-optimize': [
    'references/refactoring-examples.md',
    'scripts/review-conventions.mjs',
    'scripts/validate.mjs',
  ],
};

export function createDefaults() {
  return [
    {
      id: 'conventions-cli',
      path: 'rules/conventions/conventions-cli.md',
      bytes: bytes(
        convention('Conventions CLI', 'Read before updating skills.').replace(
          'trigger:',
          'defaultConvention: conventions-cli\ntrigger:',
        ),
      ),
    },
    {
      id: 'conventions-usage',
      path: 'rules/conventions/conventions-usage.md',
      bytes: bytes(
        convention(
          'Conventions usage',
          'Read before editing conventions.',
        ).replace('trigger:', 'defaultConvention: conventions-usage\ntrigger:'),
      ),
    },
  ];
}

export function createResources() {
  return compose(
    '2.1.0',
    Object.fromEntries(
      Object.entries(support).map(([id, paths]) => [
        id,
        {
          'SKILL.md': skill(
            id,
            'license: MIT\nmetadata:\n  generatedBy: "@devel-solid/conventions"\n  generatorVersion: "2.1.0"\n',
          ),
          'references/note.md': bytes('Own support.\n'),
          ...Object.fromEntries(
            ['scripts/lib/index.mjs', ...paths].map((file) => [
              file,
              bytes('Operational support.\n'),
            ]),
          ),
        },
      ]),
    ),
    createDefaults(),
  );
}

export async function run(
  fs,
  command,
  options = {},
  expected = 0,
  assets = createResources(),
) {
  const before = fs.writes.length;
  const operation = { install, doctor }[command];
  const { result, exitCode } = operation(
    { repoRoot: fs.root, ...options },
    { io: fs.io, resources: assets },
  );
  assert.equal(exitCode, expected, JSON.stringify(result));
  if (
    options.dryRun ||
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

export function defaultRules() {
  const [cli, usage] = createDefaults();
  return {
    path: 'conventions/' + cli.path,
    template: cli.bytes,
    usage: 'conventions/' + usage.path,
    usageTemplate: usage.bytes,
  };
}

export const codes = (result) => result.diagnostics.map((item) => item.code);
