---
name: conventions-publish
description: Prepare, publish or resume an authorized @devel-solid/conventions release from this repository through a protected pull request and GitHub Actions, then verify npm delivery and clean up the release branch locally and on GitHub.
---

# Publish Conventions

## Require GitHub CLI before any changes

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

Require the exact active repository and write access (WRITE, MAINTAIN or ADMIN) for delivery. Abort if `gh` is missing, unauthenticated, unauthorized or unable to complete a required operation. Report the failed step and completed effects. Never install, log in or switch accounts during publication. Distinguish pending checks and recoverable workflow failures from loss of CLI access.

## Establish scope and resume point

Confirm the request, intended work, Git root, remote devel-solid/conventions and public root package. Use this skill's [candidate checker](scripts/check.mjs) from the skill directory with `node scripts/check.mjs --repo-root <root>`. Reject installed copies, private packages and workspaces. Use the project's pinned Node and pnpm from the verified root for preparation.

Inspect local changes including staging and untracked files, remote main, release branches and PRs (including closed ones), Actions attempts, annotated tags and npm records. Match the actual work to its previous effects. Resume at the first missing step, even after a lost response. For a merged PR, resume monitoring. After verified delivery, resume only unfinished branch cleanup. Never repeat completed steps just because an earlier invocation stopped. If main already carries an unpublished version, reconcile that candidate first. A later no-bump merge cannot release it.

A publication request covers scoped preparation, branch delivery, integration, npm verification and automatic cleanup of the dedicated release branch. Respect narrower requests. For preparation only, stop after local validation and report the diff without committing, pushing or opening a PR. Keep previews read-only. Leave host installation and consumers untouched.

Before delivery verify the effective protections described below and the workflow's Trusted Publishing identity for this repository, `publish.yml`, environment `npm` and public registry. Reuse known working trust. Only involve the user for genuinely missing authority, a decision or a required account action. Never collect tokens, use a local upload, create a release tag locally, force-push or rewrite history.

## Remove only the related change

Before versioning a new candidate, run `openspec list --json` and verify the project root. Recover a failed lookup or report the blocker. Never interpret a lookup error as an empty list.

- Compare the request, completed diff, branch and commits with each open change's proposal, specs and tasks. A name, date, position or count alone cannot establish scope.
- Continue without cleanup for an empty list or clearly unrelated changes, even a single one. If the evidence is ambiguous, preserve every candidate and ask one focused question before deletion or versioning.
- For one clear match, inspect its entire tree, including hidden, ignored, staged and untracked content. Verify its canonical directory is a direct child of the project's changes root. Reject links, aliases, escapes and unrelated edits. Record the selected change and affected paths before removing just that directory without archiving. If only the second of three matches, remove only the second and proceed without confirmation. Preserve other changes and their staging.

## Prepare one version

1. Reuse a scoped branch or create one from current main. Isolate unrelated work without discarding or staging it. Assess completed impact since the last verified release, including the public CLI, installed inventory and managed replacement. Choose a patch for compatible fixes, minor for compatible additions and major for breaking production changes. Keep major zero in beta until promotion is requested. Honor an explicit compatible version. Check numeric X.Y.Z against current main, remote tags and npm versions. Require a newer, unused identity for new work.
2. At the package root run `pnpm version <version> --no-git-tag-version --no-git-checks` once. On resume reuse an already prepared matching version. Inspect the manifest and preserve unrelated pins and the lockfile graph.
3. Run `pnpm run dogfood` after versioning to build the checkout CLI, install all three matching skill stamps and synchronize the index. Never edit managed copies by hand. Run focused units for the affected behavior, then `pnpm run check`.
4. On failure hold the commit and push, report completed effects including removal, repair within scope and repeat affected generation and checks on the current contents. A failed check does not consume a new version. Inspect the exact proposed commit including tracked change removals, source, version and derived files. Exclude unrelated files and hunks even if already staged. Verify the committed tree matches the validated scope before pushing.

## Integrate through one protected PR

- Use `gh api` to verify effective rules, protection and deployment restrictions. Confirm main requires a current PR, strict freshness and the GitHub Actions check `Conventions PR validation` with no bypass, force pushes or deletion. Check that release tags cannot be moved or deleted and the npm environment only permits main. Missing protection blocks delivery. Respect reviews and other required checks.
- Report the scoped diff, version and destination. Push only the validated branch with native Git. Find its PR with `gh pr list --base main --head <branch> --state all`. Reuse a match or open one with `gh pr create --draft --base main --head <branch>` and explicit title and body. Make the target version and automatic npm effect explicit. Mark the authorized draft ready with `gh pr ready <number>` once the scope is complete. Record the repository, PR number, head branch name, head SHA and base SHA with `gh pr view`. Track whether the branch was created or dedicated exclusively to this release. Refresh that evidence after authorized changes.
- For a version increase, use a branch in this repository. The required PR validation includes storage of the inspected tarball. For delayed PRs check the artifact's expiry with `gh api` before enabling merge. If missing or expired, suspend auto-merge and rerun the full validation while the PR is open.
- Monitor `gh pr checks <number> --required` and `gh pr view`. If already eligible, use `gh pr merge <number> --match-head-commit <sha>` with an allowed strategy. Prefer `--merge` to preserve head ancestry for local cleanup. Omit `--delete-branch` so the skill waits for npm verification. While waiting, add `--auto` to enable auto-merge against that head when supported and only if this operation controls updates to the branch. Otherwise monitor and merge against the expected head as soon as eligible. Never override protections. Missing, pending, skipped, neutral, cancelled, failed or timed-out validation cannot authorize integration. Inspect failed work and retry transient failures on the same revision.
- Monitor for closure, base movement, unexpected changes and disabled auto-merge. On any head or base change suspend pending auto-merge, discard old results, inspect the new scope and safely bring the branch up to date. Stop for unauthorized changes or unresolved conflicts. Recheck version availability and generated resources. If another release claimed the version, choose a fresh compatible version within authorization or resolve an explicit version conflict. Repeat affected preparation and validation in the same PR. Never let a competing bump become a silent no-op.
- Use `gh pr view <number> --json state,mergedAt,mergeCommit,headRefName,headRefOid,baseRefName` to confirm GitHub actually merged the intended head into main and obtain the integrated commit SHA. A PR closed without merge ends this attempt, even during validation. Report closure without reopening, merging or starting publication.

## Follow the integrated commit through npm

1. Use `gh run list --workflow publish.yml --event push --branch main --commit <sha>` for the exact integrated SHA. Follow it with `gh run watch <id> --exit-status` and inspect jobs using `gh run view <id> --json jobs,attempt,headSha,conclusion`. Record the run URL, ID and attempt. Follow that run through artifact selection, download, tag, upload and verification. Poll with backoff while it progresses. A missing run after bounded discovery, a skipped release job or another green run cannot establish delivery.
2. Read the delivery log with `gh run view <id> --attempt <attempt> --log`. Record the selected PR run, attempt and artifact ID. Match them to the successful `node.yml` validation of the merged head. Compare the SHA-512 from its inspection log to the verified download and the single `Integrity: sha512-...` line on the remote annotated `conventions-v<version>` tag. Confirm the tag targets the integrated commit. Confirm the run verified npm name, version, license, executable, registry integrity and downloaded archive bytes. For pending verification use the [read-only verifier](scripts/verify-published.mjs) from the exact candidate root with `RELEASE_VERSION`, `RELEASE_INTEGRITY` and `PNPM_CONFIG_REGISTRY=https://registry.npmjs.org/` taken from verified evidence.
3. On failure, cancellation or lost response inspect all prior attempts and current remote evidence. Automatically retry transient failures up to twice on the same commit with backoff, using `gh run rerun <id>` where safe. Every delivery attempt must use the same PR artifact. If its provenance, availability or integrity cannot be established, stop before tagging or uploading. Never rebuild, repack or rerun PR validation after merge to replace it. Reuse matching tags. Only retry an upload when registry absence and evidence of no upload or explicit rejection agree. Resolve authentication failures first. An accepted upload, availability timeout, missing evidence or uncertain outcome permits only read retries. A temporary 404 cannot justify another upload. The verifier makes up to six read attempts ten seconds apart. Preserve conflicting tags, identities or bytes and stop unsafe actions.
4. Proceed to branch cleanup only after confirming integration and matching tag, registry and downloaded bytes. If a required control, conflicting evidence, account action or exhausted retries block progress, report completed effects, exact failure and safe resume point. Distinguish an accepted upload pending verification from a verified release. Never claim success from cancellation, a tag or an upload exit code alone.

## Clean up the verified release branch

Automatically remove only the dedicated source branch of the verified merged PR. Confirm its repository, name and final head SHA against the recorded evidence. Exclude main, the default branch, shared or protected branches and branches used as head or base by another open PR. Never infer ownership from a prefix. Preserve branches with uncertain ownership or evidence of reuse for other work.

1. Fetch main from the verified origin and confirm the integrated commit is an ancestor of `origin/main`. Check both branch tips, `git status --porcelain` and `git worktree list --porcelain`. If a tip moved, the release checkout has pending work or another worktree uses the branch, preserve it and report why. In a clean checkout on the release branch or main, confirm main can fast-forward, switch to main if needed and run `git merge --ff-only origin/main`. Leave unrelated checkouts alone.
2. Use `git ls-remote --heads origin refs/heads/<branch>`. A successful empty result means the remote branch is already gone. A lookup error leaves cleanup pending. For an exact match, use `git push --force-with-lease=refs/heads/<branch>:<head-sha> origin --delete refs/heads/<branch>` to reject a concurrent push. This lease applies only to deletion. Never retry with a different SHA. Confirm remote absence, then remove any matching stale tracking ref with `git branch -dr -- origin/<branch>`.
3. Require `git merge-base --is-ancestor <head-sha> main` before local deletion. Recheck the local tip against the recorded head and remove it with `git branch -d -- <branch>`. If a squash or rebase removed that ancestry, preserve the local branch and report it. Never force local deletion. Verify absence with `git branch --list <branch>`. Already absent branches need no action.

Report the PR, validation attempt, artifact ID, merged SHA, delivery attempt, tag, integrity, npm version and each cleanup result. If a branch gained a commit during publication, keep it and report verified delivery with cleanup pending. Never rerun publication to fix cleanup.
