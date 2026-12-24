import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkInvocation } from '../../src/utils/invocations.mjs';

const app = {
  name: 'app',
  dependencies: { '@local/library': 'workspace:*' },
  devDependencies: { prettier: 'catalog:' },
  scripts: { check: 'tooling-repository-check', test: 'node --test' },
};
const lib = {
  name: '@local/library',
  bin: { 'tooling-repository-check': './src/example.mjs' },
  scripts: {
    prepare: 'node src/setup.mjs',
    check: 'node --check src/index.mjs',
  },
};
const projects = new Map([
  [app.name, app],
  [lib.name, lib],
]);

test('automation consumes named tasks independent of the executable location', () => {
  const verify = (text) => checkInvocation(text, 'hook', app, projects);
  verify('pnpm --filter @local/library --fail-if-no-match run prepare');
  verify('pnpm run check');
  verify('pnpm exec prettier --check .');
  verify('pnpm exec tooling-repository-check');
  for (const command of [
    'pnpm --silent exec tooling-repository-missing',
    'pnpm exec unknown-command',
  ])
    assert.throws(() => verify(command), /unknown executable/);
  assert.throws(
    () => verify('pnpm --filter @local/library run removed'),
    /unknown script/,
  );
  assert.throws(() => verify('pnpm run missing'), /unknown script/);
  assert.throws(
    () => verify('node packages/library/src/setup.mjs'),
    /public command/,
  );
  assert.throws(() => verify('packages/library/dist/cli.js'), /public command/);
});

test('a recursive wrapper needs at least one selected member implementing the task', () => {
  const root = { name: 'root', scripts: { build: 'pnpm -r run build' } };
  const members = new Map([...projects, [root.name, root]]);
  const verify = (command) =>
    checkInvocation(command, 'root script build', root, members, {
      rootScript: true,
    });
  verify('pnpm run build');
  assert.throws(() => verify(root.scripts.build), /unknown script build/);
  members.set('cli', {
    name: 'cli',
    scripts: { build: 'node src/scripts/build.mjs' },
  });
  verify(root.scripts.build);
  verify('pnpm --recursive --filter cli run build');
  assert.throws(
    () => verify('pnpm --filter=@local/library -r run build'),
    /unknown script build/,
  );
  assert.throws(
    () => verify('pnpm -r --filter unknown run build'),
    /unknown script build/,
  );
});

test('root scripts resolve direct binaries by declaration regardless of name', () => {
  const verify = (text) =>
    checkInvocation(text, 'root script', app, projects, { rootScript: true });
  verify('pnpm -r run check && tooling-repository-check');
  verify('prettier --check .');
  assert.throws(
    () => verify('tooling-repository-missing'),
    /unknown executable/,
  );
  assert.throws(
    () => verify('pnpm run check && retired-command'),
    /unknown executable/,
  );
  assert.throws(
    () =>
      checkInvocation(
        'pnpm exec tooling-repository-check',
        'hook',
        { name: 'other' },
        projects,
      ),
    /unknown executable/,
  );
});
