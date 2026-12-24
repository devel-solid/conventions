// Resource test: tooling executable and pre-install scripts
import assert from 'node:assert/strict';
import { accessSync, constants, readFileSync } from 'node:fs';
import { test } from 'node:test';

test('tooling exposes one installed executable and keeps bootstrap scripts independent', () => {
  const { bin, scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.deepEqual(bin, { tooling: './src/cli.mjs' });
  accessSync(bin.tooling, constants.X_OK);
  for (const script of ['dev:setup', 'dev:verify-tools', 'git:pre-push']) {
    const path = 'src/commands/' + script.replace(':', '/') + '.mjs';
    assert.equal(scripts[script], 'node ' + path);
    accessSync(path, constants.R_OK);
  }
});
