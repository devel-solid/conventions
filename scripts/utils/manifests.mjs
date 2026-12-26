import assert from 'node:assert/strict';

export function checkManifest(pkg, lock, files) {
  const programs = new Set(
    [...files].filter(
      (file) =>
        file.startsWith('scripts/') &&
        !file.startsWith('scripts/utils/') &&
        file.endsWith('.mjs'),
    ),
  );
  const native = {
    'dev:test': "node --test 'tests/**/*.test.mjs'",
    'dev:format': 'prettier --write .',
    'dev:check-format': 'prettier --check .',
  };
  for (const [name, command] of Object.entries(native))
    assert.equal(pkg.scripts?.[name], command, 'package.json scripts.' + name);
  for (const [name, command] of Object.entries(pkg.scripts)) {
    const at = 'package.json scripts.' + name;
    assert.match(
      name,
      /^(?:dev|ci|release):[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u,
      at,
    );
    if (Object.hasOwn(native, name)) continue;
    const path = 'scripts/' + name.replace(':', '/') + '.mjs';
    assert.equal(command, 'node ' + path, at);
    assert(programs.delete(path), at + ' missing ' + path);
  }
  for (const path of programs) assert.fail('Unregistered program ' + path);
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
