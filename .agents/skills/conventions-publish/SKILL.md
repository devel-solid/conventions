---
name: conventions-publish
description: Prepare, publish or resume an authorized @devel-solid/conventions release from this repository through a protected pull request and GitHub Actions, then verify npm delivery and clean up the release branch locally and on GitHub.
---

# Publish Conventions

One authorized release request covers preparation, protected integration, npm verification and branch cleanup. Keep control until delivery is verified or a concrete blocker requires intervention. Respect previews and preparation-only limits. Leave the host and consumers untouched.

## Start or resume

Discover the repository-local `conventions-ci` skill by identity in this checkout. Read its entrypoint and use its shared stages in this session. Stop before changes if it is missing or ambiguous. Never ask the user to run a second skill or fall back to standalone integration.

1. Start with CI's **Check access and resume** on every invocation. Use authenticated `gh` exclusively for GitHub, native Git over SSH for source control and pnpm for package operations. Abort on missing access. Never collect credentials.
2. Set `PUBLISH_SKILL` to this skill's resolved directory. For a merged PR go directly to delivery verification at the integrated SHA. For verified delivery resume only pending cleanup. Never restart version selection on a lost response.
3. Before preparing work run the read-only [version diagnostic](scripts/versions.mjs) from the Git root with CI's current main SHA. Append an explicit or already prepared target when applicable.

   ```sh
   node "$PUBLISH_SKILL/scripts/versions.mjs" "$BASE_SHA"
   ```

   It includes the [candidate check](scripts/check.mjs), verifies the last release and separates integrated work from branch commits and pending paths. Review the actual diffs and reconcile prior PRs, tags and npm records before writes. Refresh incomplete history only when authorized. A mismatch between main and npm latest requires recovery first. A later unchanged merge cannot publish that version.

4. Before release preparation for delivery, require CI's effective main protections, protection against updates and deletion of release tags and the GitHub environment `npm` restricted to main. Stop if missing. Use established npm Trusted Publishing without an administrative lookup, local npm login or browser. Only on setup, a binding or permission change, or publishing authentication failure, confirm direct publish permission for this package on the public registry from `devel-solid/conventions`, `publish.yml`, environment `npm`. Resolve trust before retrying. Never change credentials or settings implicitly, upload locally or create a release tag locally.

## Prepare one release

1. For new work use CI's **Prepare the related work** through selection of all related changes, safe removal and branch selection. Use one combined candidate and one PR. Preserve unrelated changes. Resume an existing candidate at the first missing step.
2. Assess the complete impact since the last verified release, including already integrated changes whose OpenSpec files are gone. Inspect the public CLI, installed inventory and managed replacement. Use the available candidates as options. Choose patch for compatible fixes, minor for compatible additions and major for breaking production changes. Keep major zero in beta until promotion is requested. Honor an explicit compatible version. Require numeric X.Y.Z newer than main and npm latest, unused on npm and in remote tags.
3. At the package root run `pnpm version <version> --no-git-tag-version --no-git-checks` once. On resume reuse an already prepared matching version. Inspect the manifest and preserve unrelated pins and the lockfile graph.
4. Supply the selected version to CI's **Check the version** and **Validate and deliver**. Let the shared helper dogfood and validate the combined work once after versioning. Reuse that version after a failed check. For local preparation stop after validation and the diff.

## Integrate the release

Use CI's **Integrate through one protected PR** with the explicit release target. Before allowing merge, rerun `node "$PUBLISH_SKILL/scripts/versions.mjs" "$BASE_SHA" "$VERSION"` with the exact target, require explicit availability and ensure the PR describes the automatic npm effect. If the base or head changes, re-evaluate the complete impact and version. Resolve a competing bump with a fresh compatible version within authorization or stop for an explicit version conflict. Repeat affected preparation and checks in the same PR. An unchanged merge cannot satisfy a release.

Require successful validation and storage of the inspected archive for the exact PR revision. Check artifact expiry with `gh api` before merge on delayed PRs. If missing or expired, suspend merge and rerun full validation while the PR is open. Record the authorized version, validation run and attempt, merge evidence and branch ownership.

## Verify delivery and clean up

Use CI's **Verify delivery and clean up** once with the exact release version. The shared command waits for the main workflow and confirms the PR artifact, annotated tag and npm byte verification before any cleanup. Do not repeat the log review or download the package on success. Report the PR, validation attempt, artifact ID, merged SHA, delivery attempt, tag, integrity, npm version and both cleanup results.

## Recover an interrupted release

- After a registration timeout resume the same revision. For lost observation reconcile the run and attempt. Never query npm or trigger another run during an active upload. Once terminal, inspect incomplete evidence before retrying. A skipped publication, cancellation, tag or upload exit code alone cannot prove delivery.
- For uncertain acceptance, pending availability or an inconclusive registry check use the [read-only verifier](scripts/verify-published.mjs) from the exact candidate root with `RELEASE_VERSION`, the inspected `RELEASE_INTEGRITY` and `PNPM_CONFIG_REGISTRY=https://registry.npmjs.org/`. It makes up to six reads ten seconds apart. A temporary 404 never authorizes another upload. Local verification cannot replace missing provenance or override conflicting evidence.
- Retry transient failures up to twice with backoff using `gh run rerun <id>` only when safe. Before an upload retry require registry absence and evidence across all prior attempts of no upload or explicit rejection. Resolve authentication failures first. If acceptance is possible, retry only reads. Require the same PR artifact and matching tag on every attempt. Never replace the archive, move a tag or repeat PR validation after merge.
- If blocked, report completed effects, the failed check and safe resume point. Preserve branches until verification succeeds. A cleanup failure after verified delivery requires cleanup recovery alone. Never repeat publication to repair cleanup.
