import { publicationJobs } from '../publication.mjs';
import {
  repo,
  base,
  name,
  head,
  merge,
  integrity,
} from './release-fixtures.mjs';

const oid = merge;
const api = 'gh api repos/' + repo + '/';
const workflow =
  api +
  'actions/workflows/publish.yml/runs?branch=main&event=push&head_sha=' +
  base;
const jobs = api + 'actions/runs/41/attempts/2/jobs';
const main = base + '\trefs/heads/main';

export function createVersionState(version = '1.9.9') {
  const [major, minor, patch] = version.split('.').map(Number);
  const data = {
    name,
    version,
    versions: [version, '1.10.0'],
    'dist-tags': { latest: version },
    'dist.integrity': integrity,
  };
  const tag = {
    sha: oid,
    tag: 'conventions-v' + version,
    object: { type: 'commit', sha: base },
    message: 'Integrity: ' + integrity + '\n',
  };
  const { plan, job } = publicationJobs(base);
  const run = {
    head_sha: base,
    status: 'completed',
    conclusion: 'success',
    id: 41,
    run_attempt: 2,
    path: '.github/workflows/publish.yml',
    head_branch: 'main',
    event: 'push',
  };
  const state = {
    'git rev-parse --is-shallow-repository': 'false',
    'git ls-remote --refs': [
      main,
      oid + '\trefs/tags/' + tag.tag,
      head + '\trefs/tags/conventions-v' + [major, minor, patch + 1].join('.'),
    ].join('\n'),
    ['git show ' + base + ':packages/cli/package.json']: { name, version },
    [workflow]: { total_count: 1, workflow_runs: [run] },
    [jobs]: { total_count: 2, jobs: [plan, job] },
    [api + 'git/tags/' + oid]: tag,
    'pnpm view': data,
    'git merge-base': base,
    'git rev-list': head,
    'git diff --name-only -z': { queue: ['skill.md\0', 'edited\0'] },
    'git diff --cached': 'staged\0',
    'git ls-files': 'new file \0',
  };

  return { state, data, tag, run, plan, job, workflow, jobs };
}
