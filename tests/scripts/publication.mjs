import { page, validation } from './archive.mjs';
import {
  createWorkflowData,
  base,
  prior,
  oid,
  api,
  version,
} from './ci/workflow.mjs';

export function publicationJobs(commit, conclusion = 'success') {
  const success = {
    ...(commit && { head_sha: commit }),
    status: 'completed',
    conclusion: 'success',
  };
  const plan = { ...success, name: 'plan' };
  const steps = [
    ['Download the approved PR tarball', 'success'],
    ['Verify downloaded bytes, reconcile npm and bind the tag', 'success'],
    ['Upload if authorized', 'success'],
    ['Confirm rejected upload', 'skipped'],
    ['Verify registry metadata, downloaded bytes and remote tag', conclusion],
  ].map(([name, conclusion]) => ({ name, conclusion, status: 'completed' }));
  const job = { ...success, name: 'Publish to npm', conclusion, steps };
  return { plan, job, steps };
}

export function recovery() {
  const { integrity, pr, registry, pkg, evidence } = createWorkflowData();
  const parent = 'f'.repeat(40);
  const tree = evidence.tree;
  const merged = {
    ...pr,
    merge_commit_sha: base,
    base: { ...pr.base, sha: parent },
  };
  const record = { ...evidence, base: parent };
  const {
    responses,
    artifact,
    run: validationRun,
    job: validationJob,
  } = validation(
    merged,
    { ...record, version: prior, integrity },
    record.digest,
  );
  const run = {
    id: 7,
    path: '.github/workflows/publish.yml',
    head_sha: base,
    head_branch: 'main',
    event: 'push',
    run_attempt: 1,
    status: 'completed',
    conclusion: 'failure',
  };
  const { plan, job } = publicationJobs(base, 'failure');
  const tag = {
    sha: oid,
    tag: 'conventions-v' + prior,
    object: { type: 'commit', sha: base },
    message: 'Integrity: ' + integrity + '\nRelease: ' + JSON.stringify(record),
  };
  const original = { ...pkg, version: prior };
  const published = {
    ...original,
    bin: pkg.publishConfig.bin,
    dist: { integrity, tarball: 'https://registry.npmjs.org/fixture.tgz' },
  };
  const jobs = api + 'actions/runs/7/attempts/1/jobs';
  const attempt =
    api + `actions/runs/${record.runId}/attempts/${record.attempt}`;
  const data = {
    ...responses(),
    [attempt]: validationRun,
    [api +
    'actions/workflows/publish.yml/runs?branch=main&event=push&head_sha=' +
    base]: page('workflow_runs', [run]),
    [jobs]: page('jobs', [plan, job]),
    ['git show ' + base + ':packages/cli/package.json']: original,
    ['git rev-parse ' + base + '^1']: parent,
    ['git rev-parse ' + base + '^{tree}']: tree,
    ['git merge-base --is-ancestor ' + parent + ' ' + base]: '',
    [api + 'commits/' + base + '/pulls']: [merged],
    [api + 'git/ref/tags/' + tag.tag]: { object: { type: 'tag', sha: oid } },
    [api + 'git/tags/' + oid]: tag,
    ['git rev-parse refs/tags/' + tag.tag]: oid,
    ['git tag --list conventions-v' + version]: '',
    registry: { ...registry, versions: { [prior]: published } },
  };
  return {
    data,
    attempt,
    jobs,
    tag,
    published,
    record,
    parent,
    responses,
    artifact,
    validationRun,
    validationJob,
  };
}
