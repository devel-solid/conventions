import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../../fixture.mjs';

test('test discovery runs product, command and helper suites and propagates failure', (t) => {
  const { run, write } = fixture(t);
  write('tools/tsc', '#!/bin/sh\necho compile\n', 0o755);
  for (const [file, code] of [
    ['tests/unit/product', "console.log('product unit')"],
    ['scripts/tests/commands/dev/command', "console.log('command test')"],
    ['scripts/tests/helpers/helper', "throw Error('helper failed')"],
  ])
    write(file + '.test.mjs', code);
  const result = run('dev:test');
  assert.equal(result.status, 1, result.stderr);
  for (const message of [
    'compile',
    'product unit',
    'command test',
    'helper failed',
  ])
    assert.ok(result.stdout.includes(message), result.stdout);
});
