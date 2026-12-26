// Resource test: root package and checkout entry points
import assert from 'node:assert/strict';
import { accessSync, constants, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';

test('the root owns the only lockfile importer, product bin and internal script', () => {
  const { bin, scripts, devDependencies } = JSON.parse(
    readFileSync('package.json', 'utf8'),
  );
  assert.deepEqual(bin, { conventions: 'src/cli.mjs' });
  assert.deepEqual(scripts, { tools: 'node tooling/index.mjs' });
  const lock = parse(readFileSync('pnpm-lock.yaml', 'utf8'));
  assert.deepEqual(Object.keys(lock.importers), ['.']);
  assert.equal(lock.catalogs, undefined);
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(lock.importers['.'].devDependencies).map(
        ([name, item]) => [name, item.specifier],
      ),
    ),
    devDependencies,
  );
  for (const path of [bin.conventions, 'install', '.githooks/pre-push'])
    accessSync(path, constants.X_OK);
});
