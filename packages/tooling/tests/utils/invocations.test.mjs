import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkInvocation } from '../../src/utils/invocations.mjs';

const app = {
  name: 'app',
  dependencies: { '@local/library': 'workspace:*' },
  devDependencies: { prettier: 'catalog:' },
  scripts: { check: 'tooling repository check', test: 'node --test' },
};
const lib = {
  name: '@local/library',
  bin: { tooling: './src/example.mjs', unrelated: './src/other.mjs' },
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
  verify('pnpm exec tooling repository check');
  verify('pnpm --filter app --fail-if-no-match exec tooling ci plan');
  verify('pnpm exec unrelated');
  for (const command of [
    'pnpm --filter=@local/library exec tooling ci plan',
    'pnpm --silent exec tooling-repository-check',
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

test('the same tooling selectors work in automation and direct calls', () => {
  for (const selectors of [
    '--help',
    'publish --help',
    'ci verify',
    'publish verify "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"',
    'publish check-merge "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"',
  ]) {
    checkInvocation('tooling ' + selectors, 'root', app, projects, {
      rootScript: true,
    });
    checkInvocation('pnpm exec tooling ' + selectors, 'action', app, projects);
    checkInvocation(
      'CONVENTIONS_HOST_PATH="$PATH" pnpm --silent exec tooling ' + selectors,
      'publisher',
      app,
      projects,
    );
  }
});

test('invalid group or operation diagnostics include the source and rejected selectors', () => {
  for (const command of [
    'tooling',
    'tooling ci',
    'tooling --help extra',
    'tooling dev --help',
    'tooling ci check-merge',
    'tooling publish chek-merge',
    'tooling repository chek',
    'tooling ci $OPERATION',
  ]) {
    const reject = (text, rootScript) =>
      assert.throws(
        () => checkInvocation(text, 'source', app, projects, { rootScript }),
        { message: 'source calls invalid command ' + command },
      );
    reject('pnpm run check && ' + command, true);
    reject(command, false);
    reject('pnpm --silent exec ' + command, false);
  }
});

test('selectors cannot cross shell command boundaries or hide a later typo', () => {
  const verify = (text) => checkInvocation(text, 'workflow', app, projects);
  verify('pnpm exec tooling ci verify\npnpm exec tooling ci confirm');
  verify('pnpm run check "$(pnpm exec tooling ci plan)"');
  assert.throws(
    () => verify('pnpm run check "$(pnpm exec tooling ci plna)"'),
    /invalid command tooling ci plna/,
  );
  for (const separator of [';', '&&', '||', '|', '\n']) {
    assert.throws(
      () => verify('pnpm exec tooling ci' + separator + 'plan'),
      /invalid command tooling ci/,
    );
    assert.throws(
      () =>
        verify(
          'pnpm exec tooling ci plan' + separator + 'pnpm exec tooling ci plna',
        ),
      /invalid command tooling ci plna/,
    );
  }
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
  verify('pnpm -r run check && tooling repository check');
  verify('prettier --check .');
  verify('unrelated --flag');
  assert.throws(() => verify('tooling-repository-check'), /unknown executable/);
  assert.throws(
    () => verify('pnpm run check && retired-command'),
    /unknown executable/,
  );
  assert.throws(
    () =>
      checkInvocation(
        'pnpm exec tooling repository check',
        'hook',
        { name: 'other' },
        projects,
      ),
    /unknown executable/,
  );
});
