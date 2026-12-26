import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundle, writeDistribution } from '../../../src/utils/assembly.mjs';
import { createResources } from './operations.mjs';

function compiler(
  resources,
  { input = 'src/dep.mjs', imports = [], external = 'node:fs' } = {},
) {
  return ({ define }) => {
    assert.deepEqual(
      JSON.parse(JSON.parse(define.__CONVENTIONS_INVENTORY__)),
      resources.inventory,
    );
    return {
      outputFiles: [{ contents: Buffer.from('#!/usr/bin/env node\n') }],
      metafile: {
        inputs: {
          'src/cli.mjs': { imports: [{ path: input }] },
          [input]: { imports },
        },
        outputs: { 'cli.js': { imports: [{ path: external }] } },
      },
    };
  };
}
test('the CLI carries the inventory and the exact producer bytes', async () => {
  const resources = createResources();
  const files = await bundle(resources, compiler(resources));
  assert.ok(files.has('dist/cli.js'));
  for (const [path, bytes] of Object.entries(resources.conventions))
    assert.deepEqual(files.get('dist/assets/conventions/' + path), bytes);
  for (const [id, tree] of Object.entries(resources.skills))
    for (const [path, bytes] of Object.entries(tree))
      assert.deepEqual(
        files.get('dist/assets/skills/' + id + '/' + path),
        bytes,
      );
});
test('test support and unbundled dependencies fail assembly', async () => {
  const resources = createResources();
  for (const options of [
    { input: 'tests/cli.test.mjs' },
    { input: 'fixtures/data.mjs' },
    { imports: [{ path: 'node:test/reporters' }] },
    { external: 'node:test' },
  ])
    await assert.rejects(
      bundle(resources, compiler(resources, options)),
      /Test-only/,
    );
  await assert.rejects(
    bundle(
      resources,
      compiler(resources, { external: '@devel-solid/conventions-utils' }),
    ),
    /Unbundled/,
  );
});

test('refuse an aliased output before removing or writing any files', () => {
  const root = '/workspace';
  const io = {
    lstatSync(path) {
      assert.equal(path, '/workspace/dist');
      return { isSymbolicLink: () => true };
    },
    rmSync() {
      assert.fail('unexpected remove');
    },
    writeFileSync() {
      assert.fail('unexpected write');
    },
  };
  assert.throws(
    () => writeDistribution(root, new Map(), io),
    /must not use an alias/,
  );
});
