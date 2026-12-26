import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fixture } from '../fixture.mjs';

test('dev:build writes the assembled candidate once to the validated root and stops on failure', (t) => {
  const { run, write } = fixture(t);
  write(
    'src/utils/candidate.mjs',
    `export function validate(path) {
      console.log('validate', path);
      if (process.env.FAIL === 'validate') throw Error('validation failed');
      return { root: 'validated root', candidate: 'source' };
    }`,
  );
  write(
    'src/utils/assembly.mjs',
    `import { writeFileSync } from 'node:fs';
    export async function distribution(candidate) {
      console.log('assemble', candidate);
      if (process.env.FAIL === 'assemble') throw Error('assembly failed');
      return 'assembled files';
    }
    export function writeDistribution(root, files) {
      console.log('write', root, files);
      if (process.env.FAIL === 'write') throw Error('write failed');
      writeFileSync('output', files);
    }`,
  );
  const calls = [
    'validate .',
    'assemble source',
    'write validated root assembled files',
  ];
  for (const [FAIL, count, message] of [
    ['', 3, null],
    ['validate', 1, /validation failed/u],
    ['assemble', 2, /assembly failed/u],
    ['write', 3, /write failed/u],
  ]) {
    const output = write('output', 'previous build');
    const result = run('dev:build', [], { env: { FAIL } });
    assert.ifError(result.error);
    assert.equal(result.status, FAIL ? 1 : 0, result.stderr);
    assert.deepEqual(result.stdout.trim().split('\n'), calls.slice(0, count));
    if (message) assert.match(result.stderr, message);
    else assert.equal(result.stderr, '');
    assert.equal(
      readFileSync(output, 'utf8'),
      FAIL ? 'previous build' : 'assembled files',
    );
  }
});
