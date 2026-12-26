import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkBundle,
  createBundleOptions,
} from '../../../src/utils/bundle.mjs';

test('bundle options isolate entry points and banners between builds', () => {
  const first = createBundleOptions('src/start.mjs');
  const second = createBundleOptions('src/start.mjs');
  first.entryPoints.push('other.mjs');
  first.banner.js = 'changed';
  assert.deepEqual(second, createBundleOptions('src/start.mjs'));
  assert.deepEqual(second.entryPoints, ['src/start.mjs']);
  assert.match(second.banner.js, /createRequire/);
  assert.equal(second.write, false);
  assert.equal(second.metafile, true);
});

test('test runner references are forbidden in transitive inputs and every output', () => {
  for (const path of ['node:test', 'node:test/reporters']) {
    const inputs = {
      'src/start.mjs': { imports: [{ path: 'node_modules/lib/index.js' }] },
      'node_modules/lib/index.js': { imports: [{ path }] },
    };
    assert.throws(
      () => checkBundle({ inputs, outputs: {} }),
      /Test-only bundle input: node_modules\/lib\/index.js/,
    );
    const outputs = {
      'main.js': { imports: [{ path: 'node:fs' }] },
      'other.js': { imports: [{ path }] },
    };
    assert.throws(() => checkBundle({ inputs: {}, outputs }), {
      message: 'Test-only dependency in other.js: ' + path,
    });
  }
});

test('regular Node built-ins remain usable while unresolved packages fail', () => {
  const imports = [{ path: 'node:path/posix' }, { path: 'fs' }];
  const outputs = { 'out.js': { imports } };
  checkBundle({ inputs: {}, outputs });
  imports.push({ path: 'yaml' });
  assert.throws(
    () => checkBundle({ inputs: {}, outputs }),
    /Unbundled dependency in out.js: yaml/,
  );
});

test('bundle inputs admit injected metadata and exclude repository automation', () => {
  const check = (input) =>
    checkBundle({ inputs: { [input]: { imports: [] } }, outputs: {} });
  check('<define:__CONVENTIONS_RUNTIME__>');
  for (const file of [
    'tooling/utils/run.mjs',
    'install',
    '.agents/skills/local/scripts/code.mjs',
  ])
    assert.throws(() => check(file), /Checkout-only/);
});
