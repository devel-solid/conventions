// Resource test: CI workflows and composite action
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { getWorkspace } from '../fixture.mjs';
import { parse } from 'yaml';
import {
  VALIDATION_JOB,
  PLAN_JOB,
  PUBLISH_JOB,
  DOWNLOAD_STEP,
  PREPARE_STEP,
  UPLOAD_STEP,
  REJECTION_STEP,
  VERIFY_STEP,
} from '../../../scripts/utils/workflow-labels.mjs';

function checkEvidence(jobs) {
  for (const [id, name] of [
    ['plan', PLAN_JOB],
    ['publish', PUBLISH_JOB],
  ]) {
    const matches = Object.keys(jobs).filter(
      (key) => (jobs[key].name ?? key) === name,
    );
    assert.deepEqual(matches, [id], 'Expected one job named ' + name);
  }
  function step(name) {
    const matches = jobs.publish.steps.filter((item) => item.name === name);
    assert.equal(matches.length, 1, 'Expected one publish step named ' + name);
    return matches[0];
  }
  const download = step(DOWNLOAD_STEP);
  const prepare = step(PREPARE_STEP);
  const upload = step(UPLOAD_STEP);
  const rejection = step(REJECTION_STEP);
  const verify = step(VERIFY_STEP);
  const ordered = [download, prepare, upload, rejection, verify];
  assert.deepEqual(
    jobs.publish.steps.filter((item) => ordered.includes(item)),
    ordered,
  );
  for (const item of ordered) {
    assert.ok(!item['continue-on-error'], item.name);
    if (item !== rejection) assert.equal(item.if, undefined, item.name);
  }
  assert.match(download.uses, /^actions\/download-artifact@/u);
  assert.equal(download.with.path, '${{ runner.temp }}/pr-release');
  assert.equal(prepare.run, 'pnpm ci:prepare');
  assert.equal(prepare.id, 'prepare');
  assert.equal(prepare.env.PR_ARTIFACT, '${{ needs.plan.outputs.artifact }}');
  assert.equal(upload.run, 'pnpm ci:upload');
  assert.equal(upload.id, 'upload');
  assert.equal(
    upload.env.UPLOAD_ALLOWED,
    '${{ steps.prepare.outputs.upload }}',
  );
  assert.equal(
    rejection.if,
    "failure() && steps.upload.outputs.rejected == 'true'",
  );
  assert.equal(verify.run, 'pnpm ci:verify');
}

test('publication binds upload authorization and rejection to the correct steps', () => {
  const { jobs } = workflows().release;
  checkEvidence(jobs);
  const upload = jobs.publish.steps.find((step) => step.name === UPLOAD_STEP);
  for (const replacement of [
    [],
    [{ ...upload, name: 'Renamed' }],
    [upload, upload],
  ]) {
    const steps = jobs.publish.steps.flatMap((step) =>
      step === upload ? replacement : [step],
    );
    assert.throws(
      () => checkEvidence({ ...jobs, publish: { ...jobs.publish, steps } }),
      /Expected one publish step named Upload if authorized/u,
    );
  }
  assert.throws(
    () => checkEvidence({ ...jobs, duplicate: jobs.publish }),
    /Expected one job/,
  );
});

function workflows() {
  const workspace = getWorkspace();
  const read = (file) =>
    parse(readFileSync(workspace + '/.github/' + file, 'utf8'));
  return {
    node: read('workflows/node.yml'),
    release: read('workflows/publish.yml'),
    action: read('actions/setup-checkout/action.yml'),
  };
}

test('only PR validation cancels superseded runs for the same PR', () => {
  const { node, release } = workflows();
  assert.deepEqual(node.concurrency, {
    group: 'node-checks-pr-${{ github.event.pull_request.number }}',
    'cancel-in-progress': true,
  });
  assert.equal(release.concurrency, undefined);
  assert.deepEqual(release.jobs.publish.concurrency, {
    group: 'publish-conventions',
    queue: 'max',
  });
});

test('external actions use full commit SHAs', () => {
  const { node, release, action } = workflows();
  for (const job of [
    ...Object.values(node.jobs),
    ...Object.values(release.jobs),
    action.runs,
  ]) {
    for (const { uses } of job.steps)
      if (uses && !uses.startsWith('./')) assert.match(uses, /@[0-9a-f]{40}$/u);
  }
});

test('each job installs dependencies before running CI subcommands and only the PR builds the CLI', () => {
  const { node, release, action } = workflows();
  const { package: build } = node.jobs,
    { plan, publish } = release.jobs;
  assert.deepEqual(Object.keys(node.jobs), ['package']);
  const readOnly = {
    actions: 'read',
    contents: 'read',
    'pull-requests': 'read',
  };
  assert.deepEqual(node.permissions, readOnly);
  assert.deepEqual(plan.permissions, readOnly);
  assert.deepEqual(publish.permissions, {
    actions: 'read',
    contents: 'write',
    'id-token': 'write',
  });
  assert.equal(publish.needs, 'plan');
  assert.equal(
    plan.steps.find((step) => step.run === 'pnpm ci:plan').id,
    'plan',
  );
  assert.equal(plan.outputs.artifact, '${{ steps.plan.outputs.artifact }}');
  assert.equal(publish.environment, 'npm');
  assert.equal(publish.env.PNPM_CONFIG_REGISTRY, 'https://registry.npmjs.org/');
  const download = publish.steps.find(
    (step) => step.name === DOWNLOAD_STEP,
  ).with;
  assert.equal(
    download['run-id'],
    '${{ fromJSON(needs.plan.outputs.artifact).runId }}',
  );
  assert.equal(
    download['artifact-ids'],
    '${{ fromJSON(needs.plan.outputs.artifact).artifactId }}',
  );
  assert.equal(download['digest-mismatch'], 'error');
  assert.equal(download['skip-decompress'], true);
  assert.equal(
    build.steps.find((step) => step.id === 'inspect').run,
    'pnpm ci:inspect',
  );
  const store = build.steps.find((step) => step.id === 'store');
  assert.match(store.uses, /^actions\/upload-artifact@/u);
  assert.equal(store.with.path, '${{ steps.inspect.outputs.archive }}');
  assert.equal(store.with.archive, false);
  assert.equal(store.with['if-no-files-found'], 'error');
  assert.equal(build.name, VALIDATION_JOB);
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
  assert.equal(action.runs.steps.at(-1).run, './install --ci');
  const key = 'PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN';
  for (const scope of [...action.runs.steps, action, node, release])
    assert.equal(scope.env?.[key], undefined);
  function commands(job) {
    assert.equal(job.steps[1].uses, './.github/actions/setup-checkout');
    for (const scope of [job, ...job.steps])
      assert.equal(scope.env?.[key], undefined);
    return job.steps
      .flatMap((step) => step.run?.split('\n') ?? [])
      .filter((line) => line.startsWith('pnpm '));
  }
  assert.deepEqual(commands(build), [
    'pnpm ci:version',
    'pnpm dev:check',
    'pnpm dev:build',
    'pnpm ci:inspect',
  ]);
  assert.deepEqual(commands(plan), ['pnpm ci:plan']);
  assert.deepEqual(commands(publish), [
    'pnpm ci:prepare',
    'pnpm ci:upload',
    'pnpm ci:verify',
  ]);
});
