import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';

const pnpm = JSON.parse(readFileSync('package.json', 'utf8')).engines.pnpm;

test('verify-tools checks both exact pins before installation', (t) => {
  const { run, write } = fixture(t);
  write('pnpm-workspace.yaml', 'verifyDepsBeforeRun: error\n');
  function verify(
    node = readFileSync('.nvmrc', 'utf8').trim(),
    version = pnpm,
  ) {
    return run('dev:verify-tools', [], {
      bootstrap: true,
      commands: { 'pnpm --version': version },
      env: { NODE_VERSION: node },
    });
  }
  assert.equal(verify().status, 0);
  assert.notEqual(verify('23.0.0').status, 0);
  assert.notEqual(verify(undefined, 'old').status, 0);
});
