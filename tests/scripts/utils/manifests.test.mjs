import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkManifest } from '../../../scripts/utils/manifests.mjs';

const files = new Set(['scripts/dev/check.mjs']);
const native = {
  'dev:test': "node --test 'tests/**/*.test.mjs'",
  'dev:format': 'prettier --write .',
  'dev:check-format': 'prettier --check .',
};
function manifest() {
  return {
    name: '@devel-solid/conventions',
    devDependencies: { prettier: '1.0.0' },
    bin: { conventions: 'src/cli.mjs' },
    publishConfig: { bin: { conventions: 'dist/cli.js' } },
    scripts: { ...native, 'dev:check': 'node scripts/dev/check.mjs' },
  };
}

test('each registered name launches its matching program exactly once', () => {
  const pkg = manifest(),
    lock = { importers: { '.': {} } };
  checkManifest(pkg, lock, files);
  for (const key of Object.keys(native)) {
    const incomplete = manifest();
    delete incomplete.scripts[key];
    assert.throws(
      () => checkManifest(incomplete, lock, files),
      (err) => err.message.includes(key),
    );
  }
  for (const name of [
    'check',
    'dev:check:all',
    'Dev:check',
    'dev:check--all',
    'app:check',
    'dev:alias',
  ])
    assert.throws(
      () =>
        checkManifest(
          { ...pkg, scripts: { ...native, [name]: pkg.scripts['dev:check'] } },
          lock,
          files,
        ),
      /package.json scripts/,
    );
  assert.throws(() => checkManifest(pkg, lock, []), /missing scripts/);
  assert.throws(
    () => checkManifest({ ...pkg, scripts: native }, lock, files),
    /Unregistered/,
  );
  for (const override of [
    { scripts: { ...native, 'dev:check': 'pnpm dev:test' } },
    { scripts: { ...native, 'dev:check': 'node scripts/dev/check.mjs | cat' } },
    { scripts: { ...pkg.scripts, 'dev:check-format': 'prettier --write .' } },
    { bin: { ...pkg.bin, extra: 'scripts/dev/check.mjs' } },
    { publishConfig: { bin: pkg.bin } },
    { workspaces: ['packages/*'] },
  ])
    assert.throws(() => checkManifest({ ...pkg, ...override }, lock, files));
  for (const importers of [{}, { '.': {}, other: {} }])
    assert.throws(() => checkManifest(pkg, { importers }, files), /importer/);
});

test('the root pins direct external dependencies without internal links', () => {
  const pkg = manifest(),
    lock = { importers: { '.': {} } };
  for (const name of [pkg.name, pkg.name + '-utils'])
    assert.throws(
      () =>
        checkManifest(
          { ...pkg, devDependencies: { [name]: '1.0.0' } },
          lock,
          files,
        ),
      /internal/,
    );
  for (const version of ['workspace:*', 'catalog:', '*', '~1.2.3'])
    assert.throws(
      () =>
        checkManifest(
          { ...pkg, devDependencies: { yaml: version } },
          lock,
          files,
        ),
      /Pin the exact version of yaml/,
    );
});
