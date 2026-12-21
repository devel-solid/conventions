---
name: conventions-publish
description: Prepare, deliver or resume changes to main in devel-solid/conventions. Verify the npm release from GitHub Actions, update the publisher's global CLI and clean up the dedicated branch.
---

# Publish Conventions

Every merge to `main` publishes one version, including internal changes. One authorized delivery request covers preparation, PR, merge, npm verification, automatic global CLI update on the publishing machine and branch cleanup. If the request forbids publication, explain the conflict and stop before delivery. A branch, manifest or open PR grants no authority. Keep previews read-only. Local preparation and verification alone leave the global CLI unchanged. Leave consumer projects untouched.

## Start or resume

Set `PUBLISH_SKILL` to this skill's resolved directory. From the Git root run [preflight](scripts/preflight.mjs) before writes on every invocation. For preview or local release preparation substitute `local` for `start`.

```sh
export GH_HOST=github.com GH_REPO=devel-solid/conventions GH_PROMPT_DISABLED=1
node "$PUBLISH_SKILL/scripts/preflight.mjs" start
```

Use authenticated `gh` exclusively for GitHub, native Git over SSH in a terminal for source control and pnpm for package operations. Stop on failed prerequisites. Never collect credentials, switch accounts, install prerequisites, change settings or bypass hooks or protections.

Compare local edits, staging, untracked files and commits with the returned branch, PR and run evidence. Query missing history with `gh`. Resume at the first unfinished step.

- A closed unmerged PR ends the attempt. Leave it closed.
- For a merged PR go directly to verification using the original base, head, version and branch. If only cleanup remains, resume that step. Never bump again after losing a response.
- For a new or open PR, use the current remote main SHA as `BASE_SHA`. Fetch needed revisions from the verified origin for delivery and confirm full SHAs against the remote. In previews report missing evidence without fetching.

Before delivery preparation require effective main protections, release tags protected against updates and deletion, and the GitHub environment `npm` restricted to main. Use `gh api` to check the tag rules and environment. Use established npm Trusted Publishing without a browser or local npm login. Only on setup, binding or permission changes, or publishing authentication failure, confirm direct public registry publication from `devel-solid/conventions`, `publish.yml`, environment `npm`. Stop on missing controls. Never upload or create release tags locally.

## Prepare one candidate

1. Run the [version diagnostic](scripts/versions.mjs) before preparation. Append the exact target if specified or already prepared.

   ```sh
   node "$PUBLISH_SKILL/scripts/versions.mjs" "$BASE_SHA"
   ```

   Require npm latest, its annotated tag and integrity, and successful publication evidence for this exact base. Reconcile any incomplete release first. Review the branch and pending diffs, including the public CLI, installed inventory and managed replacement. Select the highest impact across the PR. Use patch for internal work or compatible fixes, minor for compatible additions and major for breaking product changes. Keep major zero in beta until promotion is requested. Honor an explicit compatible target. Require an available numeric `VERSION` above main and npm latest, unused in npm and remote tags.

2. For a preview, report the scope and version without writes. For an already prepared candidate use `node "$PUBLISH_SKILL/scripts/validate.mjs" preview "$BASE_SHA" "$VERSION"`. Stop here for previews.
3. Isolate unrelated work and staging without discarding them. Stop if the combined candidate, including all non-ignored files, cannot be isolated. Reuse a dedicated branch or create one from current main in this repository. Record ownership.
4. Run `openspec list --json` and verify the project root before cleanup or versioning. Stop on lookup failure. Match the diff and commits against proposals, specs and tasks. Select only clearly related completed changes. If none match, continue without deletion. Resolve ambiguity before deleting anything. Inspect every selected tree, including hidden, ignored, staged and untracked files. Require canonical direct children of the changes root. Reject the whole batch on links, aliases, escapes or unrelated contents. Record the paths, recheck each tree and remove only those directories without archiving. After interruption report removals and recheck remaining paths.
5. Run `pnpm version "$VERSION" --no-git-tag-version --no-git-checks` once. Reuse a matching version on resume. Preserve unrelated pins and the lockfile graph. Run the [version check](scripts/check-version.mjs) and [validation](scripts/validate.mjs) on the combined work. For local release preparation substitute `local` for `check`, report the diff and stop before committing.

   ```sh
   node "$PUBLISH_SKILL/scripts/check-version.mjs" "$BASE_SHA" worktree "$VERSION"
   node "$PUBLISH_SKILL/scripts/validate.mjs" check "$BASE_SHA" "$VERSION"
   ```

   Validation refreshes generated resources and runs the full local check once. On failure withhold commits and push, repair within scope and revalidate the same version. Never edit managed copies manually.

## Deliver through one protected PR

1. Review the validated tree, including removals and generated files. Commit only that scope, one commit per separable change. Refresh main and confirm the combined tree matches validation. Record the full `HEAD_SHA`, version and destination. Check an existing PR head with the same version command before reusing it.

   ```sh
   node "$PUBLISH_SKILL/scripts/check-version.mjs" "$BASE_SHA" "$HEAD_SHA" "$VERSION"
   node "$PUBLISH_SKILL/scripts/validate.mjs" push "$RECEIPT" "$HEAD_SHA"
   ```

   Use the single-use receipt from this check within 15 minutes. If interrupted before push, run `node "$PUBLISH_SKILL/scripts/validate.mjs" discard "$RECEIPT"`. Validate again on resume. Never force-push. Inspect the remote tip after an uncertain push before retrying.

2. Find the matching PR with `gh pr list --base main --head "$BRANCH" --state all`. Reuse it or use `gh pr create --draft --base main --head "$BRANCH"` with a title and body describing the version and automatic npm publication. Run `gh pr ready "$PR"` when complete. Require current successful checks and reviews. Recheck availability and merge eligibility just before merge.

   ```sh
   node "$PUBLISH_SKILL/scripts/preflight.mjs" watch "$PR" "$BASE_SHA" "$HEAD_SHA"
   node "$PUBLISH_SKILL/scripts/versions.mjs" "$BASE_SHA" "$VERSION"
   node "$PUBLISH_SKILL/scripts/preflight.mjs" merge "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"
   ```

3. Record the matching run and attempt. Require the inspected archive for this revision. Check expiry with `gh api` on delayed PRs. For missing or expired artifacts, suspend merge and rerun full validation while open. Retry only transient failures on the same revision. Merge as soon as eligible using `gh pr merge "$PR" --match-head-commit "$HEAD_SHA" --merge` where permitted. Omit `--delete-branch`. Allow `--auto` only after these checks and under exclusive control of branch updates.
4. Monitor closure, branch movement and disabled auto-merge. On base or head changes suspend auto-merge, reassess scope and version, and repeat affected checks in the same PR. Stop for unexpected work, unresolved conflicts or a conflicting explicit target. Confirm the intended merge and integrated SHA with `gh pr view "$PR" --json state,mergedAt,mergeCommit,headRefName,headRefOid,baseRefName`.

## Verify delivery, update the CLI and clean up

Fetch main from the verified origin. Run [cleanup](scripts/cleanup.mjs) once for the dedicated branch. It verifies the publication job, PR artifact, annotated tag and npm bytes before any local update or branch deletion. For a read-only preview use `plan` instead of `apply`.

```sh
node "$PUBLISH_SKILL/scripts/cleanup.mjs" apply "$BRANCH" "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"
```

The [host update](scripts/host-cli.mjs) uses global pnpm to install the exact verified version and checks `conventions --version` on the original PATH. It preserves a current or newer CLI. A local failure leaves npm success intact and allows safe branch cleanup to proceed.

When only the CLI update remains or branch ownership is uncertain, use the original release identifiers to verify delivery and update the host without branch changes. A branch prefix alone cannot establish ownership.

```sh
node "$PUBLISH_SKILL/scripts/cleanup.mjs" host "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"
```

For verification alone use [outcome](scripts/outcome.mjs) via `node "$PUBLISH_SKILL/scripts/outcome.mjs" "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"`.

Report the PR, validation run and attempt, artifact ID, merge SHA, delivery run and attempt, tag, integrity and npm version. Report the host status, executable, target and observed version separately from both branch results. Avoid duplicate log review or downloads on success.

## Recover the same release

- PR and main workflow discovery wait up to two minutes. On timeout or disconnection reconcile the revision, run ID and attempt. Resume observation. Never query npm or start another run during an active upload.
- After a terminal result, investigate missing evidence. A skipped job, tag or upload exit code alone cannot prove delivery. If npm may have accepted the upload, retry only reads. Use the [read-only verifier](scripts/verify-published.mjs) from the exact candidate root with `RELEASE_VERSION`, the inspected `RELEASE_INTEGRITY` and `PNPM_CONFIG_REGISTRY=https://registry.npmjs.org/`. A temporary 404 cannot authorize another upload. Local checks cannot replace missing provenance.
- Retry transient failures up to twice with backoff using `gh run rerun <id>` only after confirming registry absence and proving every prior attempt either never uploaded or was explicitly rejected. Resolve authentication failures first. Preserve the integrated SHA, version, artifact and tag identity. Never rebuild, move a tag or repeat PR validation after merge.
- On failure report completed effects, the failed check and safe resume point. Preserve branches until delivery is verified. For a failed CLI update, report the local cause and resume with `host` once cleanup is complete. For pending branch cleanup resume with `apply`. Never repeat publication to repair either step.
