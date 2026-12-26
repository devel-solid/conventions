import assert from 'node:assert/strict';

export function checkManifest(pkg, lock) {
  assert.deepEqual(
    pkg.scripts,
    { tools: 'node tooling/index.mjs' },
    'package.json must register only the tools script',
  );
  assert.deepEqual(pkg.bin, { conventions: 'src/cli.mjs' });
  assert.deepEqual(pkg.publishConfig?.bin, { conventions: 'dist/cli.js' });
  assert.deepEqual(
    Object.keys(lock.importers ?? {}),
    ['.'],
    'pnpm-lock.yaml must have one root importer',
  );
  assert(
    !Object.hasOwn(pkg, 'workspaces'),
    'Unexpected workspaces declaration',
  );
  for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) {
    assert(
      name !== pkg.name && !name.startsWith(pkg.name + '-'),
      'Unexpected internal dependency ' + name,
    );
    assert.match(
      version,
      /^\d+\.\d+\.\d+$/u,
      'Pin the exact version of ' + name,
    );
  }
}
