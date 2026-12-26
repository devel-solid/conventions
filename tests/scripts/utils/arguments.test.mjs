import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixture } from '../fixture.mjs';

test('invalid inputs stop before checkout, workflow or release operations', (t) => {
  const { run, write } = fixture(t);
  write(
    'src/utils/assembly.mjs',
    'export function distribution(){} export function writeDistribution(){} export function assembleResources(){}',
  );
  write(
    'src/utils/candidate.mjs',
    'export function validate(){throw new Error("Unexpected validation")}',
  );
  for (const [name, ...args] of [
    ['dev:build', 'extra'],
    ['dev:dogfood', 'extra'],
    ['ci:inspect', 'extra'],
    ['ci:upload', '--unknown'],
    ['ci:version', 'extra'],
    ['ci:plan', 'extra'],
    ['ci:prepare', 'extra'],
    ['ci:verify', '--registry-only', '--registry-only'],
    ['ci:verify', '--unknown'],
    ['release:start', 'extra'],
    ['release:prepare', 'base'],
    ['release:verify', '1', 'base', 'head'],
    ['release:cleanup', 'topic', '1', 'base', 'head', 'version', 'extra'],
    ['release:check-merge', '1', 'base', 'head', 'version', 'extra'],
    ['release:versions'],
    ['release:versions', 'base', '--head', 'sha'],
    ['release:versions', 'base', 'version', '--head'],
    ['release:versions', 'base', 'version', '--head', 'a', '--head=b'],
    ['release:versions', 'base', 'version', '--head='],
  ]) {
    const result = run(name, args);
    assert.equal(result.status, 2, name + ' ' + result.stderr);
    assert.equal(result.stdout, '');
    assert.ok(result.stderr);
  }
});
