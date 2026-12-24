import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

test('pinned tools precede CI commands and PR checks precede packaging', () => {
  const read = (file) =>
    parse(readFileSync('.github/workflows/' + file + '.yml', 'utf8'));
  const node = read('node'),
    release = read('publish');
  const { package: build } = node.jobs,
    { plan, publish } = release.jobs;
  assert.deepEqual(Object.keys(node.jobs), ['package']);
  assert.equal(build.name, 'Conventions PR validation');
  assert.equal(build.if, undefined);
  const storage = build.steps.at(-1);
  assert.deepEqual(storage.env, {
    ARTIFACT_ID: '${{ steps.store.outputs.artifact-id }}',
    STORED: '${{ steps.store.outputs.artifact-digest }}',
    EXPECTED: '${{ steps.inspect.outputs.digest }}',
  });
  assert.match(
    storage.run,
    /test -n "\$ARTIFACT_ID"\s+test -n "\$EXPECTED"\s+test "\$STORED" = "\$EXPECTED"/,
  );
  for (const job of [build, plan, publish])
    assert.equal(job.steps[1].uses, './.github/actions/setup-tools');
  const action = parse(
    readFileSync('.github/actions/setup-tools/action.yml', 'utf8'),
  );
  const tools = action.runs.steps.at(-1);
  assert.equal(tools.run, 'pnpm run dev:verify-tools');
  const key = 'PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN';
  for (const scope of [tools, build.steps[2], release])
    assert.equal(scope.env[key], 'false');
  for (const scope of [node, build, ...build.steps.slice(3)])
    assert.equal(scope.env?.[key], undefined);
  assert.match(
    build.steps.map((s) => s.run).join('\n'),
    /ci:version\s+pnpm ci --prod=false\s+pnpm run dev:check\s+pnpm run dev:build\s+pnpm run ci:inspect/,
  );
});
