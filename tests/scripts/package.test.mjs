// Resource test: root package and checkout entry points
import assert from 'node:assert/strict';
import { accessSync, constants, globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { checkManifest } from '../../scripts/utils/manifests.mjs';

test('the root owns the only lockfile importer, product bin and script catalog', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const { bin, scripts, devDependencies } = pkg;
  const expected = [
    'dev:build',
    'dev:test',
    'dev:check',
    'dev:format',
    'dev:check-format',
    'dev:dogfood',
    'dev:inspect',
    'ci:version',
    'ci:inspect',
    'ci:plan',
    'ci:prepare',
    'ci:upload',
    'ci:verify',
    'release:start',
    'release:versions',
    'release:prepare',
    'release:check-merge',
    'release:verify',
    'release:cleanup',
  ];
  assert.deepEqual(Object.keys(scripts).sort(), expected.sort());
  const lock = parse(readFileSync('pnpm-lock.yaml', 'utf8'));
  checkManifest(pkg, lock, globSync('scripts/**/*.mjs'));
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
