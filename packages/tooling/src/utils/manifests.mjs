import assert from 'node:assert/strict';
import { PACKAGE_NAME } from './release.mjs';

export function checkRootCli(root, workspace) {
  assert(
    root.devDependencies?.[PACKAGE_NAME] === 'workspace:*' &&
      !Object.hasOwn(root.dependencies ?? {}, PACKAGE_NAME) &&
      workspace.get(PACKAGE_NAME)?.bin?.conventions,
    'The root must consume the conventions executable through a workspace:* development dependency',
  );
}

export function dependency(pkg, name) {
  return pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
}

export function checkManifest(pkg, required, workspace) {
  // pnpm enforces requiredScripts on the requested task, not its prerequisites.
  for (const task of required)
    assert(pkg.scripts?.[task]?.trim(), pkg.name + ' is missing ' + task);
  for (const [name, version] of Object.entries({
    ...pkg.dependencies,
    ...pkg.devDependencies,
  })) {
    const expected = workspace.has(name) ? 'workspace:*' : 'catalog:';
    assert.equal(
      version,
      expected,
      pkg.name + ' must use ' + expected + ' for ' + name,
    );
  }
  for (const [key, value] of Object.entries(pkg.scripts ?? {})) {
    assert(
      !/(?:\.\.\/|packages\/[^/\s]+\/|node_modules\/)/u.test(value),
      pkg.name + '#' + key + ' calls a private path',
    );
  }
}
