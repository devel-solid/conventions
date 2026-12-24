import { repo, base, head, release, integrity } from './tools.mjs';
import { validation } from '../../archive.mjs';

const required = 'Conventions PR validation';
const rule = {
  strict_required_status_checks_policy: true,
  required_status_checks: [{ context: required, integration_id: 15368 }],
};
export const rules = [
  'deletion',
  'non_fast_forward',
  'pull_request',
  'required_status_checks',
].map((type) => ({ type, ruleset_id: 1, parameters: rule }));
export const check = {
  name: required,
  conclusion: 'SUCCESS',
  detailsUrl: 'https://github.com/' + repo + '/actions/runs/42/job/3',
};
export const pr = {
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
export const {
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
  { base, tree, version: release[3], attempt: 1, integrity },
  'sha256:' + 'b'.repeat(64),
);
export const branchRules = 'gh api repos/' + repo + '/rules/branches/main';
export const responses = {
  [branchRules]: rules,
  'gh api': { enforcement: 'active', bypass_actors: [] },
  'gh pr list': [pr],
  'gh pr view': pr,
  'gh run list': [],
  'git merge-base --is-ancestor': '',
  ['git rev-parse ' + head + '^{tree}']: tree,
  ...evidence(),
};
