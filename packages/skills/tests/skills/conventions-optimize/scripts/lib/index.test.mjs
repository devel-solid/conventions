import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convention,
  memory,
  render,
} from '@devel-solid/conventions-utils/testing';
import {
  validate,
  sync,
} from '../../../../../src/skills/conventions-optimize/scripts/lib/index.mjs';

test('Optimize validates locally and indexes the completed split without the retired rule', () => {
  const original = {
    path: 'conventions/rules/testing/testing.md',
    text: convention(),
  };
  const state = memory({
    [original.path]: original.text,
    'AGENTS.md': render([original]),
  });
  const options = { repoRoot: state.root };
  const dependencies = { io: state.io };
  assert.equal(validate(options, dependencies).exitCode, 0);
  assert.deepEqual(state.writes, []);
  const replacements = [
    {
      path: 'conventions/rules/testing/fixture-independence.md',
      text: convention('Fixture independence', 'Read when sharing fixtures.'),
    },
    {
      path: 'conventions/rules/testing/fixed-clocks.md',
      text: convention('Fixed clocks', 'Read when testing time.'),
    },
  ];
  for (const { path, text } of replacements) state.put(path, text);
  state.io.unlink(state.root + '/' + original.path);
  const response = sync(options, dependencies);
  assert.equal(response.exitCode, 0);
  assert.equal(state.text('AGENTS.md'), render(replacements));
});
