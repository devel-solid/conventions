// Resource test: tooling executable names and entry points
import assert from 'node:assert/strict';
import { accessSync, constants, readFileSync } from 'node:fs';
import { test } from 'node:test';

test('tooling binaries use their command group and operation', () => {
  const { bin } = JSON.parse(readFileSync('package.json', 'utf8'));
  for (const [name, path] of Object.entries(bin)) {
    const command = /^tooling-([a-z]+)-([a-z]+(?:-[a-z]+)*)$/u.exec(name);
    assert.ok(command, name);
    const [, group, operation] = command;
    assert.equal(path, `./src/commands/${group}/${operation}.mjs`);
    accessSync(path, constants.X_OK);
  }
});
