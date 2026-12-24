import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fixture, config as workspaceConfig } from '../../fixture.mjs';

test('verify-tools checks both exact pins before installation', (t) => {
  const { root, run, write } = fixture(t);
  const pnpm = JSON.parse(readFileSync(root + '/package.json', 'utf8')).engines
    .pnpm;
  write('pnpm-workspace.yaml', workspaceConfig);
  function verify(
    node = readFileSync(root + '/.nvmrc', 'utf8').trim(),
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
