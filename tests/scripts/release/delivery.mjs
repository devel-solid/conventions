import {
  base,
  head,
  merge,
  repo,
  target,
  name,
  integrity,
} from './release-fixtures.mjs';

export const tree = 'd'.repeat(40);
export const message = (record) =>
  'Integrity: ' + integrity + '\nRelease: ' + JSON.stringify(record);
export const registry =
  'pnpm view ' +
  name +
  '@' +
  target +
  ' --json --registry https://registry.npmjs.org/';
export const api = 'gh api repos/' + repo + '/';
export const attempt = api + 'actions/runs/11/attempts/2';
export const tag = api + 'git/tags/' + head;
export const view = 'gh run view 3 --json';

export function createDelivery() {
  const pr = {
    number: 4,
    state: 'MERGED',
    baseRefName: 'main',
    headRefName: 'topic',
    headRefOid: head,
    isCrossRepository: false,
    mergeCommit: { oid: merge },
  };
  const prepare = 'Verify downloaded bytes, reconcile npm and bind the tag';
  const verify = 'Verify registry metadata, downloaded bytes and remote tag';
  const success = { status: 'completed', conclusion: 'success' };
  const steps = [
    { name: 'Download the approved PR tarball', ...success },
    { name: prepare, ...success },
    { name: 'Upload if authorized', ...success },
    { name: 'Confirm rejected upload', ...success, conclusion: 'skipped' },
    { name: verify, ...success },
  ];
  const plan = { name: 'plan', ...success };
  const job = { name: 'Publish to npm', steps, ...success };
  const run = {
    ...success,
    databaseId: 3,
    attempt: 1,
    headSha: merge,
    event: 'push',
    headBranch: 'main',
    jobs: [plan, job],
  };
  const validation = {
    ...success,
    id: 11,
    run_attempt: 2,
    path: '.github/workflows/node.yml',
    event: 'pull_request',
    display_title: 'Validate PR 4',
    head_sha: head,
    html_url: 'https://github.com/' + repo + '/actions/runs/11',
  };
  const evidence = {
    pr: 4,
    base,
    head,
    tree,
    runId: 11,
    attempt: 2,
    artifactId: 20,
    digest: 'sha256:' + 'e'.repeat(64),
  };
  const annotation = {
    sha: head,
    object: { type: 'commit', sha: merge },
    tag: 'conventions-v' + target,
    message: message(evidence),
  };
  const metadata = { name, version: target, dist: { integrity } };
  const delivery = {
    'gh pr view': pr,
    'git merge-base': '',
    ['git rev-parse ' + merge + '^1']: base,
    'gh run list': [run],
    [view]: run,
    ['git rev-parse ' + merge + '^{tree}']: tree,
    [registry]: metadata,
    [attempt]: validation,
    [api + 'git/ref/tags/' + annotation.tag]: {
      object: { type: 'tag', sha: head },
    },
    [tag]: annotation,
  };
  return {
    pr,
    steps,
    plan,
    job,
    run,
    validation,
    evidence,
    annotation,
    metadata,
    delivery,
  };
}

export const queue = (...items) => ({ queue: structuredClone(items) });

export const opened = 'gh api --paginate';
export const writes = (calls) =>
  calls.filter((c) =>
    /^git (switch |merge |push |branch -d |update-ref )/.test(c),
  );
