---
name: conventions-ci
description: Prepare, integrate or resume work in devel-solid/conventions through a protected PR to main without changing the package version or publishing to npm. Verify the merge and clean up the dedicated branch locally and on GitHub.
---

# Integrate Conventions

Follow the active request. A full integration covers the related OpenSpec changes, branch, checks, PR, merge, verification and cleanup. For local preparation only, stop after validation and report the scoped diff without committing, pushing or opening a PR. Keep previews read-only. Respect narrower limits throughout.

Standalone integration always preserves the version. Only an authorized `conventions-publish` operation can reuse the shared stages with a release target. A changed manifest, existing branch or PR never grants release authority. Leave host installations and consumers untouched.

## Check access and resume

Set `CI_SKILL` to this skill's resolved directory. Run the [preflight](scripts/preflight.mjs) from the Git root on every start or resume, before writes.

```sh
export GH_HOST=github.com GH_REPO=devel-solid/conventions GH_PROMPT_DISABLED=1
node "$CI_SKILL/scripts/preflight.mjs" start
```

Use `local` instead of `start` for previews and preparation only. Use authenticated `gh` exclusively for GitHub and native Git over SSH for source control. Stop on failed prerequisites. Never switch accounts, install tools, change hook settings or fall back to another interface. Report completed effects, failure and safe resume point.

Compare staged, unstaged and untracked work with the returned main, branch, PR and run evidence. Query specific missing history with `gh` when needed. Resume only unfinished work. A closed unmerged PR ends the attempt. For a merged PR go to outcome verification. For verified delivery resume only cleanup. Let the publisher reconcile prior releases before writes. Skip registry checks in standalone integration.

## Check the version

Use the [version checker](scripts/check-version.mjs) from the verified repository root. Use full commit SHAs for the current main base and candidate head, with the objects available locally. For a preview report missing evidence without fetching. For delivery fetch current revisions from the verified origin and confirm they match the remote before using them.

```sh
node "$CI_SKILL/scripts/check-version.mjs" "$BASE_SHA" worktree
node "$CI_SKILL/scripts/check-version.mjs" "$BASE_SHA" "$HEAD_SHA"
```

For standalone work, run the first check before removing any change. It checks the file on disk and the staged manifest. Also check any existing PR head with the second command. Stop on conflicting inputs. Require equality even when the PR is green. For a release, wait for the publisher's version preparation and append its exact authorized version as the final argument to both checks. Never derive authorization from the candidate.

The validation, push and merge helpers repeat these checks at the relevant revisions. On any error stop, preserve edits and report the revisions and mismatch. Never adjust a version to make standalone integration pass.

## Prepare the related work

For new work run `openspec list --json` and verify the project root before cleanup or versioning. Recover a failed lookup or report the blocker. Never interpret a lookup error as an empty list.

- Match the request and actual diff, staging, branch and commits to the proposals, specs and tasks. Select every clearly related completed change. Continue without deletion if none match. Preserve unrelated changes and staging. A count or name alone proves nothing.
- Before deleting any, inspect the entire selected set, including hidden, ignored, staged and untracked files. Require canonical direct children of the verified changes root. Stop the whole batch for links, aliases, escapes or unrelated contents. Ask one focused question only for a genuinely ambiguous selection.
- Record the selection and paths, recheck each tree before removal and remove only those directories without archiving. On interruption report completed removals and inspect remaining paths again. Never substitute another open change.
- Prefer one commit per separable change on one branch and PR. Split overlapping files by attributable hunks or group inseparable work coherently. Validate the combined content.

Reuse a dedicated branch or create one from current main in this repository. Preserve unrelated work and staging. For a release, return to the publisher for version preparation now.

## Validate and deliver

Use the [delivery helper](scripts/validate.mjs) from the repository root. Isolate unrelated edits and staging without discarding them. The candidate includes all non-ignored work, including new files. Stop if the exact scope cannot be isolated.

1. Run `node "$CI_SKILL/scripts/validate.mjs" check "$BASE_SHA"` on the dedicated branch. For a release append the publisher's exact version after version preparation. For local preparation substitute `local` for `check`. A preview uses `preview` and performs only reads.
2. The helper checks the version, runs dogfooding and one complete local check, then compares the combined Git tree. Never edit managed files manually. On failure withhold commits and push, report any removal, repair within scope and validate again. For local preparation report the diff and stop.
3. Review the exact proposed tree, including tracked removals and generated files. Commit only validated work. Refresh main and confirm the final committed tree matches the checked tree. Report the diff, version and destination.
4. Use `node "$CI_SKILL/scripts/validate.mjs" push "$RECEIPT" "$HEAD_SHA"` with the single-use reference returned by this check. Use a terminal for native Git over SSH. Never force-push or disable the hook. If interrupted before push, use the helper's `discard "$RECEIPT"` command. References expire after 15 minutes. Never reuse results on resume. Inspect the exact remote tip after an uncertain push before retrying.

## Integrate through one protected PR

- Find the exact branch and repository with `gh pr list --base main --head <branch> --state all`. Reuse the matching PR or create one with `gh pr create --draft --base main --head <branch>` and an explicit title and body stating the version and expected npm effect. Mark the authorized draft ready with `gh pr ready <number>` once complete.
- Record the PR number, head branch and SHA, base SHA and evidence of exclusive branch ownership. Run `node "$CI_SKILL/scripts/preflight.mjs" watch "$PR" "$BASE_SHA" "$HEAD_SHA"` to discover and monitor the required checks. On timeout, reassess the PR before resuming the same revision. Wait for required success and reviews. Inspect failures and retry only transient ones on the same revision.
- Before merge run `node "$CI_SKILL/scripts/preflight.mjs" merge "$PR" "$BASE_SHA" "$HEAD_SHA"`. For releases append the exact target version and require the publisher's additional checks. Require fresh main protections, unchanged scope and the matching successful Actions run. Record its ID and attempt. Merge as soon as eligible with `gh pr merge <number> --match-head-commit <sha>` and an allowed strategy. Prefer `--merge` for head ancestry. Omit `--delete-branch` and never bypass protections.
- Allow `--auto` only after those checks if supported and this operation controls all branch updates. Never bypass protections. Missing, pending, skipped, neutral, failed, cancelled or timed-out validation cannot authorize merge.
- Monitor for closure, movement and disabled auto-merge. On head or base changes suspend pending auto-merge, discard previous results and recheck scope. Stop for unexpected work or unresolved conflicts. Safely update the branch, repeat affected version, generation and validation checks and refresh evidence in the same PR. Refer release conflicts to the publisher.
- Use `gh pr view <number> --json state,mergedAt,mergeCommit,headRefName,headRefOid,baseRefName` to confirm GitHub actually merged the intended head into main and obtain the integrated commit SHA. A PR closed without merge ends this attempt, even during validation. Report closure without reopening, merging or starting publication.

## Verify delivery and clean up

Fetch main from the verified origin. Use exactly one command below from the Git root. For an authorized release append the publisher's exact version as the final argument. Omit it for standalone integration.

- For normal delivery use [cleanup](scripts/cleanup.mjs) with the dedicated branch recorded for this operation. It verifies the outcome internally once before checking branch safety. Use `plan` instead of `apply` only for a requested cleanup preview.
- For verification alone or uncertain branch ownership use [outcome](scripts/outcome.mjs) and preserve the branches. Never infer ownership from a prefix.

```sh
node "$CI_SKILL/scripts/cleanup.mjs" apply "$BRANCH" "$PR" "$BASE_SHA" "$HEAD_SHA"
node "$CI_SKILL/scripts/outcome.mjs" "$PR" "$BASE_SHA" "$HEAD_SHA"
```

PR and main push discovery back off for up to two minutes. The helper watches an active main workflow to completion. If observation stops, reconcile its ID and attempt and resume the same revision. Missing registration never authorizes a new run.

Standalone success requires unchanged version, a successful plan and a skipped npm job. Never rerun publication to prove a skip. For releases return the result to the publisher for reporting or recovery. Missing or conflicting evidence blocks cleanup.

Report the PR, validation attempt, merge SHA, workflow attempt, version, npm outcome and each cleanup result. Preserve unexpected work. After partial cleanup resume with the same identities. A new invocation independently verifies delivery and retries only outstanding safe deletions. Never force deletion or repeat delivery.
