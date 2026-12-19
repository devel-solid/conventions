---
name: conventions-ci
description: Prepare, integrate or resume work in devel-solid/conventions through a protected PR to main without changing the package version or publishing to npm. Verify the merge and clean up the dedicated branch locally and on GitHub.
---

# Integrate Conventions

Follow the active request. A full integration covers the related OpenSpec change, branch, checks, PR, merge, verification and cleanup. For local preparation only, stop after validation and report the scoped diff without committing, pushing or opening a PR. Keep previews read-only. Respect narrower limits throughout.

Standalone integration always preserves the version. Only an authorized `conventions-publish` operation can reuse the shared stages with a release target. A changed manifest, existing branch or PR never grants release authority. Leave host installations and consumers untouched.

## Check access and resume

Use only the authenticated GitHub CLI (`gh`) for GitHub operations, including repository settings, PRs, Actions, logs and retries. Use `gh api` for GitHub data missing from a dedicated command. Never fall back to a browser, connector, direct HTTP client or another CLI. Keep native Git over SSH for source control and pnpm for package operations.

On every start or resume, before cleanup, versioning or writes, run the following checks in the verified checkout. Keep the same GitHub host and repository for subsequent commands.

```sh
export GH_HOST=github.com GH_REPO=devel-solid/conventions GH_PROMPT_DISABLED=1
gh --version || exit 1
gh auth status --active --hostname github.com >/dev/null 2>&1 || exit 1
gh repo view --json nameWithOwner,viewerPermission,isArchived || exit 1
gh pr list --state all --limit 1 --json number || exit 1
gh run list --limit 1 --json databaseId || exit 1
```

Require the exact active repository and write access (WRITE, MAINTAIN or ADMIN) for delivery. Abort if `gh` is missing, unauthenticated, unauthorized or unable to complete a required operation. Never install, log in or switch accounts. Distinguish pending checks and recoverable workflow failures from loss of access. On failure report completed effects, the failed step and the safe resume point.

Verify the Git root, origin fetch and push destinations, public root package `@devel-solid/conventions` and pinned Node and pnpm. Inspect staged, unstaged and untracked work, current remote main, branch tips, matching open and closed PRs and Actions attempts. Match the request to actual effects before any writes, including after a lost response.

- Resume from the first unfinished stage. For an existing PR verify its repository, branch and recorded commits. A closed, unmerged attempt ends here. Never reopen it or delete its branches automatically.
- For a merged PR recover the reviewed head, base and integrated SHA and go directly to outcome verification. If already verified, resume only pending cleanup. Never repeat preparation or create another PR for that merge.
- For a release, let `conventions-publish` reconcile its candidate and prerequisites before changes. For standalone integration, skip release prerequisites and registry checks.

Before delivery use `gh api` to confirm effective main protections require an up-to-date PR and the GitHub Actions check `Conventions PR validation`, without bypass, force pushes or deletion. Respect other checks and reviews. Stop if required controls are missing. Never rewrite history or change repository settings.

## Check the version

Use the [version checker](scripts/check-version.mjs) from the verified repository root. Set `CI_SKILL` to this skill's resolved directory. Use full commit SHAs for the current main base and candidate head, with the objects available locally. For a preview report missing evidence without fetching. For delivery fetch current revisions from the verified origin and confirm they match the remote before using them.

```sh
node "$CI_SKILL/scripts/check-version.mjs" "$BASE_SHA" worktree
node "$CI_SKILL/scripts/check-version.mjs" "$BASE_SHA" "$HEAD_SHA"
```

For standalone work, run the first check before removing any change. It checks the file on disk and the staged manifest. Also check any existing PR head with the second command. Stop on conflicting inputs. Require equality even when the PR is green. For a release, wait for the publisher's version preparation and append its exact authorized version as the final argument to both checks. Never derive authorization from the candidate.

Run the worktree check before validation and the commit check before push and again against the current PR base and head before authorizing merge. On any error stop, preserve edits and report the revisions and mismatch. Never adjust a version to make standalone integration pass.

## Prepare the related work

For new work run `openspec list --json` and verify the project root before cleanup or versioning. Recover a failed lookup or report the blocker. Never interpret a lookup error as an empty list.

- Compare the request, completed diff, branch and commits with each open change's proposal, specs and tasks. A name, date, position or count alone cannot establish scope.
- Continue without cleanup for an empty list or clearly unrelated changes, even a single one. If the evidence is ambiguous, preserve every candidate and ask one focused question before deletion or versioning.
- For one clear match, inspect its entire tree, including hidden, ignored, staged and untracked content. Verify its canonical directory is a direct child of the project's changes root. Reject links, aliases, escapes and unrelated edits. Record the selected change and affected paths before removing just that directory without archiving. If only the second of three matches, remove only the second and proceed without confirmation. Preserve other changes and their staging.

Reuse a dedicated branch or create one from current main in this repository. Preserve unrelated work and staging. For a release, return to the publisher for version preparation now.

## Validate and deliver

1. Check the prepared version, then run `pnpm run dogfood` to build the checkout CLI, install the three matching skills and synchronize the index. Never edit managed copies by hand. Run focused units for affected behavior and `pnpm run check`. On failure withhold commit and push. Report any removal, repair within scope and repeat affected generation and checks.
2. Review the exact proposed tree, including tracked removals, source, manifest and generated files. Exclude unrelated hunks even if staged. If the scoped tree differs from what passed validation, isolate it safely and validate again. Stop here for preparation only.
3. Commit only the validated scope. Verify the committed tree, refresh main and check the commit version. If either revision moved, reassess before proceeding. Report the diff, version and destination. Push only the verified branch with native Git. Never force-push commits.

## Integrate through one protected PR

- Find the exact branch and repository with `gh pr list --base main --head <branch> --state all`. Reuse the matching PR or create one with `gh pr create --draft --base main --head <branch>` and an explicit title and body stating the version and expected npm effect. Mark the authorized draft ready with `gh pr ready <number>` once complete.
- Use `gh pr view` to record the repository, PR number, head branch and SHA, base SHA and evidence of exclusive branch ownership. Monitor `gh pr checks <number> --required` and the corresponding Actions run for that revision. Inspect failed checks. Retry transient failures on the same revision. Record the successful validation run and attempt.
- Before allowing merge, confirm the current scope, protections and version against the latest base and head. For a release require the publisher's pre-merge checks. Merge as soon as eligible with `gh pr merge <number> --match-head-commit <sha>` and an allowed strategy. Prefer `--merge` for head ancestry. Omit `--delete-branch` and never bypass protections.
- While waiting, use `--auto` only if supported, this operation controls all branch updates and all remaining checks are enforced by protections. Otherwise monitor and merge the verified head directly when ready. Missing, pending, skipped, neutral, failed, cancelled or timed-out validation never authorizes a merge.
- Monitor for closure, movement and disabled auto-merge. On head or base changes suspend pending auto-merge, discard previous results and recheck scope. Stop for unexpected work or unresolved conflicts. Safely update the branch, repeat affected version, generation and validation checks and refresh evidence in the same PR. Refer release conflicts to the publisher.
- Use `gh pr view <number> --json state,mergedAt,mergeCommit,headRefName,headRefOid,baseRefName` to confirm GitHub actually merged the intended head into main and obtain the integrated commit SHA. A PR closed without merge ends this attempt, even during validation. Report closure without reopening, merging or starting publication.

## Verify the outcome

Confirm the integrated SHA is on remote main. For a release, return the repository, PR, branch ownership, head, base, validation attempt and merge evidence to the publisher. **Stop the shared procedure here until the publisher confirms npm delivery.**

For standalone integration compare the actual pre-merge main commit and integrated SHA with the version checker. Find the exact push with `gh run list --workflow publish.yml --event push --branch main --commit <sha>`. Follow that run with `gh run watch <id> --exit-status` and inspect `gh run view <id> --json headSha,attempt,conclusion,jobs,url`. Require matching SHA, successful workflow and `plan` job, and a skipped `Publish to npm` job. A failed plan can also skip publication. Poll with backoff while pending. If evidence is missing after bounded discovery, contradictory or unsuccessful, report the merge separately and preserve branches. Resume with read-only verification of that commit. Never rerun the publication workflow to prove a skip.

## Clean up the verified branch

Automatically remove only the dedicated source branch of the verified merged PR. Confirm its repository, name and final head SHA against the recorded evidence. Exclude main, the default branch, shared or protected branches and branches used as head or base by another open PR. Never infer ownership from a prefix. Preserve branches with uncertain ownership or evidence of reuse for other work.

1. Fetch main from the verified origin and confirm the integrated commit is an ancestor of `origin/main`. Check both branch tips, `git status --porcelain` and `git worktree list --porcelain`. If a tip moved, the delivery checkout has pending work or another worktree uses the branch, preserve it and report why. In a clean checkout on the delivery branch or main, confirm main can fast-forward, switch to main if needed and run `git merge --ff-only origin/main`. Leave unrelated checkouts alone.
2. Use `git ls-remote --heads origin refs/heads/<branch>`. A successful empty result means the remote branch is already gone. A lookup error leaves cleanup pending. For an exact match, use `git push --force-with-lease=refs/heads/<branch>:<head-sha> origin --delete refs/heads/<branch>` to reject a concurrent push. This lease applies only to deletion. Never retry with a different SHA. Confirm remote absence, then remove any matching stale tracking ref with `git branch -dr -- origin/<branch>`.
3. Require `git merge-base --is-ancestor <head-sha> main` before local deletion. Recheck the local tip against the recorded head and remove it with `git branch -d -- <branch>`. If a squash or rebase removed that ancestry, preserve the local branch and report it. Never force local deletion. Verify absence with `git branch --list <branch>`. Already absent branches need no action.

Report the PR, validation attempt, merged SHA, verified outcome and each cleanup result. For standalone integration include the unchanged version and the run confirming npm was skipped. Preserve branches with new work and report pending cleanup separately. Never repeat delivery to fix cleanup.
