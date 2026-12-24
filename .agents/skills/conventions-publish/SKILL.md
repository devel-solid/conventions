---
name: conventions-publish
description: Preview, prepare, deliver or resume a release of devel-solid/conventions through a protected PR and verify the package published by GitHub Actions. Update the global CLI and clean up the dedicated branch after delivery.
---

# Publish Conventions

Every merge to `main` publishes one version of `@devel-solid/conventions`, including documentation-only and internal changes. Keep private packages independent. Compare the public CLI by name at each revision, including a base with a public root package. If the request forbids publication, stop before delivery. A branch, manifest or open PR grants no authority. Authorized delivery includes updating the global CLI on the publishing machine and cleaning up the dedicated branch after verification. Keep preview, local preparation and verification alone free of these effects. Leave consumer projects untouched.

## Start or resume

Work at the Git root. Use native Git over SSH in a terminal, authenticated `gh` for GitHub and pnpm for package operations. Never collect credentials, switch accounts, install prerequisites, change settings or bypass hooks or protections.

```sh
export GH_HOST=github.com GH_REPO=devel-solid/conventions GH_PROMPT_DISABLED=1
```

- For preview or local preparation, obtain `BASE_SHA` from `git ls-remote --exit-code origin refs/heads/main`. Go to candidate selection. Keep previews read-only and report missing history without fetching.
- For delivery, run `pnpm exec tooling publish start` before writes. Compare local changes, staging and commits with the returned branch, PR and run evidence. Query missing history with `gh`. Stop on failed prerequisites. Use the remote main SHA as `BASE_SHA` for new work. Fetch needed revisions from the verified origin and confirm full SHAs.
- Resume at the first unfinished step. Leave a closed unmerged PR closed. For a merged PR go directly to verification with the original branch, base, head and version. Never bump again after losing a response.

Before delivery require strict main protection, immutable release tags and the GitHub environment `npm` restricted to main. Check tag rules and environment with `gh api`. Use established npm Trusted Publishing. For setup, binding changes or publishing authentication failures, confirm direct public registry publication from `devel-solid/conventions`, `publish.yml`, environment `npm`. Never upload or create release tags locally.

## Select and prepare one version

1. Run `pnpm exec tooling publish versions "$BASE_SHA"`. Append `"$VERSION"` for an explicit or prepared target. Require a successful publication at this base with matching npm latest, tag and integrity. Reconcile incomplete delivery first.
2. Review commits, pending changes, public CLI, installed inventory and managed replacement. Select the highest impact across the PR. Use patch for internal work or compatible fixes, minor for compatible additions and major for breaking product changes. Keep major zero in beta until promotion is requested. Honor a compatible explicit target. Require an available numeric version above main and npm latest, unused in npm and remote tags.
3. For preview, report the scope, target and whether the worktree already matches it. Stop without writes.
4. Isolate unrelated changes and staging without discarding them. For delivery use a dedicated branch from current main in this repository and record its ownership. Stop if scope or ownership is unclear.
5. Run `pnpm --filter @devel-solid/conventions --fail-if-no-match -r version "$VERSION" --no-git-tag-version --no-git-checks` once, skipping it when `worktreeMatchesTarget` is true. Preserve unrelated pins and the lockfile graph. Run `pnpm exec tooling publish prepare "$BASE_SHA" "$VERSION"` to check the version, refresh generated resources and validate. On failure repair within scope and revalidate the same version. Never edit managed copies manually. For local preparation report the diff and stop before committing.

## Deliver through one protected PR

1. Review the complete diff and commit only the validated scope, one commit per separable change. Require a clean checkout, the dedicated branch, the verified SSH origin and an active project hook. Refresh main and stop if it moved. Record the full `HEAD_SHA`. Check the committed version before pushing or reusing an existing PR. Push only the reviewed revision. The hook runs the full check again.

   ```sh
   pnpm exec tooling publish check-version "$BASE_SHA" "$HEAD_SHA" "$VERSION"
   git push origin "$HEAD_SHA:refs/heads/$BRANCH"
   ```

   Never push main or force-push. After an uncertain push inspect the remote tip before retrying.

2. Find the matching PR with `gh pr list --base main --head "$BRANCH" --state all`. Reuse it or use `gh pr create --draft --base main --head "$BRANCH"` with the version and automatic npm publication in its description. Run `gh pr ready "$PR"` when complete. Require current checks and reviews. Recheck availability and eligibility immediately before merging.

   ```sh
   pnpm exec tooling publish watch "$PR" "$BASE_SHA" "$HEAD_SHA"
   pnpm exec tooling publish versions "$BASE_SHA" "$VERSION"
   pnpm exec tooling publish check-merge "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"
   ```

3. Record `run.databaseId`, `run.attempt` and `artifactId` from the successful merge check. For a missing, expired or mismatched archive, suspend merge, rerun full validation on the open PR and repeat step 2. Merge when eligible using `gh pr merge "$PR" --match-head-commit "$HEAD_SHA" --merge`. Omit `--delete-branch`. Allow `--auto` only after these checks and under exclusive control of branch updates.
4. Monitor closure, branch movement and disabled auto-merge. On base or head changes suspend auto-merge, reassess scope and version, and repeat affected checks in the same PR. Stop for unexpected work, unresolved conflicts or a conflicting explicit target.

## Verify delivery, update the CLI and clean up

Fetch main from the verified origin. For an owned, dedicated branch run the following once with the original release identifiers. The command verifies the publication attempt, PR artifact, annotated tag and npm integrity before updating the CLI and cleaning up branches.

```sh
CONVENTIONS_HOST_PATH="$PATH" pnpm --silent exec tooling publish cleanup "$BRANCH" "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"
```

Pass the original PATH before pnpm adds project binaries. Install the exact verified version and check `conventions --version` on that PATH. Preserve a current or newer CLI. A failed local update leaves npm success intact and allows safe branch cleanup to proceed.

If branch ownership is uncertain or only the CLI update remains, verify delivery and update the host without touching branches. A branch prefix alone cannot establish ownership.

```sh
CONVENTIONS_HOST_PATH="$PATH" pnpm --silent exec tooling publish host "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"
```

For verification alone run `pnpm exec tooling publish verify "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"`. Report PR, validation run and attempt, artifact ID, merge SHA, publication run and attempt, tag, integrity and npm version. Report CLI status, executable, target, observed version and each branch result separately. Missing or conflicting evidence blocks confirmation. Never change a historical tag to add evidence.

## Recover the same release

- Discovery waits up to two minutes. On timeout or disconnection reconcile the revision, run ID and attempt. Resume observation. Never query npm or start another run during an active upload.
- After a terminal result, investigate missing evidence. A skipped job, tag or upload exit code alone cannot prove delivery. If npm may have accepted the upload, retry only reads. Use the exact candidate root with workspace dependencies installed from the frozen lockfile. Run `pnpm exec tooling ci verify` with `RELEASE_VERSION`, the inspected `RELEASE_INTEGRITY` and `PNPM_CONFIG_REGISTRY=https://registry.npmjs.org/`. A temporary 404 cannot authorize another upload. Local checks cannot replace missing provenance.
- Retry transient failures up to twice with backoff using `gh run rerun <id>` only after confirming registry absence and proving every prior attempt either never uploaded or was explicitly rejected. Resolve authentication failures first. Preserve the integrated SHA, version, artifact and tag identity. Never rebuild, move a tag or repeat PR validation after merge.
- On failure report completed effects, the failed check and the safe resume point. Reuse the complete commands above with the original arguments and host PATH. Choose `tooling publish cleanup` for pending branch work or `tooling publish host` to retry only the CLI update. Never repeat publication to repair either step.
