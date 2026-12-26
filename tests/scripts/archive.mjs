import { artifactName } from '../../scripts/utils/release.mjs';
export const page = (key, items) => ({
  [key]: structuredClone(items),
  total_count: items.length,
});
export function validation(request, candidate, digest) {
  const pr = structuredClone(request);
  const success = { status: 'completed', conclusion: 'success' };
  const { sha: head, repo } = pr.head;
  const api = 'gh api repos/' + repo.full_name + '/actions/';
  const run = {
    ...success,
    id: 42,
    display_title: `Validate PR ${pr.number}`,
    pull_requests: [pr],
    path: '.github/workflows/node.yml',
    event: 'pull_request',
    head_sha: head,
    repository: repo,
    head_repository: repo,
    run_number: 7,
    run_attempt: candidate.attempt,
  };
  const job = {
    ...success,
    id: 3,
    name: 'Conventions PR validation',
    completed_at: '2026-11-20',
  };
  const artifact = {
    id: 99,
    expired: false,
    created_at: job.completed_at,
    digest,
    workflow_run: { id: 42, head_sha: head },
    name: artifactName(candidate),
  };

  function responses({
    runs = [run],
    jobs = [job],
    artifacts = [artifact],
  } = {}) {
    const workflow = api + 'workflows/node.yml/runs?event=pull_request';
    const path = api + 'runs/' + run.id;
    return {
      [`${workflow}&head_sha=${head}&per_page=100`]: page(
        'workflow_runs',
        runs,
      ),
      [`${path}/attempts/${candidate.attempt}/jobs`]: page('jobs', jobs),
      [path + '/artifacts?per_page=100']: page('artifacts', artifacts),
    };
  }
  return { job, run, artifact, responses };
}
