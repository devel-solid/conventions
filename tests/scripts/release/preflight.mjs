import { repo, base, head, target, integrity } from './release-fixtures.mjs';
import { validation } from '../archive.mjs';

const required = 'Conventions PR validation';
export const branchRules = 'gh api repos/' + repo + '/rules/branches/main';

export function createPreflight() {
  const rule = {
    strict_required_status_checks_policy: true,
    required_status_checks: [{ context: required, integration_id: 15368 }],
  };
  const rules = [
    'deletion',
    'non_fast_forward',
    'pull_request',
    'required_status_checks',
  ].map((type) => ({ type, ruleset_id: 1, parameters: rule }));
  const check = {
    name: required,
    conclusion: 'SUCCESS',
    detailsUrl: 'https://github.com/' + repo + '/actions/runs/42/job/3',
  };
  const pr = {
    number: 4,
    headRefName: 'topic',
    baseRefName: 'main',
    state: 'OPEN',
    isDraft: false,
    isCrossRepository: false,
    headRefOid: head,
    baseRefOid: base,
    mergeStateStatus: 'CLEAN',
    statusCheckRollup: [check],
  };
  const tree = 'f'.repeat(40);
  const {
    job,
    run,
    artifact,
    responses: evidence,
  } = validation(
    {
      number: pr.number,
      base: { ref: 'main' },
      head: { sha: head, repo: { full_name: repo } },
    },
    { base, tree, version: target, attempt: 1, integrity },
    'sha256:' + 'b'.repeat(64),
  );
  const responses = {
    [branchRules]: rules,
    'gh api': { enforcement: 'active', bypass_actors: [] },
    'gh pr list': [pr],
    'gh pr view': pr,
    'gh run list': [],
    'git merge-base --is-ancestor': '',
    ['git rev-parse ' + head + '^{tree}']: tree,
    ...evidence(),
  };
  return { rules, check, pr, job, run, artifact, evidence, responses };
}
