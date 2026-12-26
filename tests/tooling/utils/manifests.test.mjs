import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkManifest } from '../../../tooling/utils/manifests.mjs';

function manifest() {
  return {
    name: '@devel-solid/conventions',
    devDependencies: { prettier: '1.0.0' },
    bin: { conventions: 'src/cli.mjs' },
    publishConfig: { bin: { conventions: 'dist/cli.js' } },
    scripts: { tools: 'node tooling/index.mjs' },
  };
}

test('one importer exposes only the product executable and tools script', () => {
  const pkg = manifest(),
    lock = { importers: { '.': {} } };
  checkManifest(pkg, lock);
  for (const override of [
    { scripts: { ...pkg.scripts, prepack: 'pnpm build' } },
    { scripts: { tooling: pkg.scripts.tools } },
    { scripts: { ...pkg.scripts, tooling: pkg.scripts.tools } },
    { scripts: { tools: 'node tooling/repository/check.mjs' } },
    { bin: { ...pkg.bin, tools: 'tooling/index.mjs' } },
    { publishConfig: { bin: pkg.bin } },
    { workspaces: ['packages/*'] },
  ])
    assert.throws(() => checkManifest({ ...pkg, ...override }, lock));
  for (const importers of [{}, { '.': {}, other: {} }])
    assert.throws(() => checkManifest(pkg, { importers }), /importer/);
});

test('the root pins direct external dependencies without internal links', () => {
  const pkg = manifest(),
    lock = { importers: { '.': {} } };
  for (const name of [pkg.name, pkg.name + '-utils'])
    assert.throws(
      () =>
        checkManifest({ ...pkg, devDependencies: { [name]: '1.0.0' } }, lock),
      /internal/,
    );
  for (const version of ['workspace:*', 'catalog:', '*', '~1.2.3'])
    assert.throws(
      () => checkManifest({ ...pkg, devDependencies: { yaml: version } }, lock),
      /Pin the exact version of yaml/,
    );
});
