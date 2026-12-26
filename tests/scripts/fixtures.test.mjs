// Resource test: repository command fixtures
import assert from 'node:assert/strict';
import child from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { test } from 'node:test';

test('importing command fixtures neither discovers executables nor reads the root manifest', async (t) => {
  const unexpected = () =>
    assert.fail('Unexpected fixture setup during import');
  t.mock.method(child, 'execFileSync', unexpected);
  t.mock.method(child, 'spawnSync', unexpected);
  const { readFileSync } = fs;
  t.mock.method(fs, 'readFileSync', (path, ...args) => {
    // Node may read the module source through this same API.
    assert.doesNotMatch(String(path), /package\.json$/u);
    return readFileSync(path, ...args);
  });
  syncBuiltinESMExports();
  try {
    await import('./fixture.mjs');
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test('only prepared command fixtures link the installed dependencies', async (t) => {
  const { fixture, getWorkspace } = await import('./fixture.mjs');
  const prepared = fixture(t);
  const bare = fixture(t, { installed: false });
  assert.equal(
    fs.realpathSync(prepared.root + '/node_modules'),
    fs.realpathSync(getWorkspace() + '/node_modules'),
  );
  assert.equal(fs.existsSync(bare.root + '/node_modules'), false);
});

test('CI fixtures give each workflow its own manifest, PR and registry', async () => {
  const { createWorkflowData, prior } = await import('./ci/workflow.mjs');
  const first = createWorkflowData();
  first.pkg.bin.conventions = 'changed';
  first.pkg.publishConfig.bin.conventions = 'changed';
  first.pr.head.repo.full_name = 'other';
  first.registry.versions[prior].dist.integrity = 'changed';
  const fresh = createWorkflowData();
  assert.equal(fresh.pkg.bin.conventions, 'src/cli.mjs');
  assert.equal(fresh.pkg.publishConfig.bin.conventions, 'dist/cli.js');
  assert.equal(fresh.pr.head.repo.full_name, 'devel-solid/conventions');
  assert.equal(fresh.registry.versions[prior].dist.integrity, fresh.integrity);
});

test('publication fixtures give each caller independent arguments, branch rules and delivery records', async () => {
  const { createRepository, createRelease, target } =
    await import('./release/release-fixtures.mjs');
  const { createPreflight } = await import('./release/preflight.mjs');
  const { createDelivery, queue } = await import('./release/delivery.mjs');
  createRelease().pop();
  createRepository().defaultBranchRef.name = 'other';
  createPreflight().rules[0].parameters.required_status_checks.pop();
  const steps = createDelivery().run.jobs[1].steps;
  const count = steps.length;
  steps.pop();
  assert.equal(createRelease().at(-1), target);
  assert.equal(createRepository().defaultBranchRef.name, 'main');
  assert.equal(
    createPreflight().rules[0].parameters.required_status_checks.length,
    1,
  );
  assert.equal(createDelivery().run.jobs[1].steps.length, count);

  const { evidence, job } = createPreflight();
  const jobs = () => Object.values(evidence()).find((page) => page.jobs).jobs;
  jobs()[0].name = 'changed';
  queue(job).queue[0].name = 'changed';
  assert.equal(jobs()[0].name, 'Conventions PR validation');
  assert.equal(job.name, 'Conventions PR validation');
});

test('pnpm starts the registered program with the checkout, arguments and streams intact', async (t) => {
  const { fixture } = await import('./fixture.mjs');
  const { root, write, run } = fixture(t);
  write(
    'scripts/dev/inspect.mjs',
    `
    import {readFileSync} from 'node:fs';
    console.log(JSON.stringify([process.argv.slice(2),process.env.MESSAGE,readFileSync(0,'utf8'),process.cwd()]));
    console.error('diagnostic');
    process.exitCode=7;
  `,
  );
  for (const name of ['dev:missing', './scripts/dev/inspect.mjs'])
    assert.throws(() => run(name), /Unregistered checkout command/);
  const args = ['two words', '*'];
  const result = run('dev:inspect', args, {
    env: { MESSAGE: 'café' },
    input: 'in\n',
  });
  assert.equal(result.status, 7, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [args, 'café', 'in\n', root]);
  assert.equal(result.stderr, 'diagnostic\n');
});
