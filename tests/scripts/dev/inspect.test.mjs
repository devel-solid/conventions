import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixture } from '../fixture.mjs';

test('inspect preserves spaces in the archive path and prints only the inspection result', (t) => {
  const { run, write } = fixture(t);
  write(
    'src/utils/candidate.mjs',
    'export function validate(root, options) { return options ?? { candidate: "source" }; }',
  );
  write(
    'src/utils/assembly.mjs',
    'export async function distribution(candidate) { return "built from " + candidate; }',
  );
  const archive = 'output/my package.tgz';
  const result = run('dev:inspect', [archive]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), {
    archive,
    canonical: 'built from source',
  });

  for (const args of [[], [''], [archive, 'extra'], ['--unknown']]) {
    const invalid = run('dev:inspect', args);
    assert.equal(invalid.status, 2, invalid.stderr);
    assert.equal(invalid.stdout, '');
    assert.ok(invalid.stderr);
  }
});
