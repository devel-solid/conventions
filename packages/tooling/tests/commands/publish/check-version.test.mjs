import { fixture } from '../../fixture.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { publisher, base } from './tools.mjs';

test('check the target worktree version against the base revision', (t) => {
  const { invoke } = publisher(t);
  assert.equal(
    invoke('tooling-publish-check-version', [base, 'worktree', '1.1.0']).result
      .before,
    '1.0.0',
  );
});

test('the root still invokes a relocated executable with arguments, streams and exit status intact', (t) => {
  const { root, write, run } = fixture(t);
  const manifest = JSON.parse(
    readFileSync(join(root, 'automation/package.json'), 'utf8'),
  );
  const target = './moved-entry.mjs';
  manifest.bin['tooling-publish-check-version'] = target;
  write('automation/package.json', JSON.stringify(manifest));
  write(
    'automation/' + target,
    `#!/usr/bin/env node
    import {readFileSync} from 'node:fs';
    console.log(JSON.stringify([...process.argv.slice(2),process.env.MESSAGE,readFileSync(0,'utf8')]));
    console.error('diagnostic');
    process.exitCode=7;
  `,
    0o755,
  );
  const args = ['two words', '', '--flag', '*'];
  const result = run('tooling-publish-check-version', args, {
    env: { MESSAGE: 'café' },
    input: 'in\n',
  });
  assert.equal(result.status, 7, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [...args, 'café', 'in\n']);
  assert.match(result.stderr, /diagnostic/);
});
