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
  const result = run('tools', ['repository', 'inspect', archive]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), {
    archive,
    canonical: 'built from source',
  });

  const empty = run('tools', ['repository', 'inspect', '']);
  assert.equal(empty.status, 1, empty.stderr);
  assert.equal(empty.stdout, '');
  assert.match(empty.stderr, /Supply one CLI archive path/);
  assert.doesNotMatch(empty.stderr, /Usage:/);
});
