import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkManifest, checkRootCli } from '../../src/utils/manifests.mjs';

test('the root owns a development link to the workspace CLI provider', () => {
  const name = '@devel-solid/conventions';
  const workspace = new Map([[name, { bin: { conventions: 'src/cli.mjs' } }]]);
  const devDependencies = { [name]: 'workspace:*' };
  checkRootCli({ devDependencies }, workspace);
  for (const root of [
    {},
    { dependencies: devDependencies },
    { dependencies: devDependencies, devDependencies },
    { devDependencies: { [name]: '4.0.0' } },
  ])
    assert.throws(
      () => checkRootCli(root, workspace),
      /development dependency/,
    );
  workspace.set(name, { bin: { other: 'src/cli.mjs' } });
  assert.throws(
    () => checkRootCli({ devDependencies }, workspace),
    /executable/,
  );
});

const app = {
  name: 'app',
  dependencies: { '@local/library': 'workspace:*' },
  devDependencies: { prettier: 'catalog:' },
  scripts: { check: 'tooling repository check', test: 'node --test' },
};
const projects = new Map([['@local/library', { name: '@local/library' }]]);

test('required prerequisites and dependency policies are enforced for each package', () => {
  const required = ['test', 'check'];
  checkManifest(app, required, projects);
  for (const task of required)
    assert.throws(
      () =>
        checkManifest(
          { ...app, scripts: { ...app.scripts, [task]: undefined } },
          required,
          projects,
        ),
      /missing/,
    );
  for (const dependencies of [
    { '@local/library': '1.0.0' },
    { external: '1.0.0' },
  ])
    assert.throws(
      () => checkManifest({ ...app, dependencies }, required, projects),
      /must use/,
    );
  assert.throws(
    () =>
      checkManifest(
        { ...app, scripts: { check: 'node ../library/src/setup.mjs' } },
        [],
        projects,
      ),
    /private path/,
  );
});
