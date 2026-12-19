---
name: conventions-publish
description: Prepare, publish or resume an authorized @devel-solid/conventions release from this repository through a protected pull request and GitHub Actions, then verify npm delivery and clean up the release branch locally and on GitHub.
---

# Publish Conventions

One authorized release request covers preparation, protected integration, npm verification and branch cleanup. Keep control until delivery is verified or a concrete blocker requires intervention. Respect previews and preparation-only limits. Leave the host and consumers untouched.

## Start or resume

Discover the repository-local `conventions-ci` skill by identity in this checkout. Read its entrypoint and use its shared stages in this session. Stop before changes if it is missing or ambiguous. Never ask the user to run a second skill or fall back to standalone integration.

1. Start with CI's **Check access and resume** on every invocation. Use authenticated `gh` exclusively for GitHub, native Git over SSH for source control and pnpm for package operations. Abort on missing access. Never collect credentials.
2. Validate the public source checkout with the [candidate checker](scripts/check.mjs) from this skill's directory using `node scripts/check.mjs --repo-root <root>`. Reject installed copies, private packages and workspaces.
3. Reconcile the scoped work, previous PRs and Actions attempts with annotated tags and npm records before any writes. If main carries an unpublished version, reconcile that exact candidate first. A later unchanged merge cannot release it. For a merged release resume verification on its integrated SHA. For verified delivery resume only CI's outstanding cleanup. Never restart from version selection on a lost response.
4. Before release preparation for delivery, verify effective main protections with CI, protection against updates and deletion of release tags, the npm environment restricted to main, and Trusted Publishing for this repository, `publish.yml`, environment `npm` and the public registry. Reuse known working trust. Block delivery if evidence is insufficient. Never upload locally or create a release tag locally.

## Prepare one release

1. For new work use CI's **Prepare the related work** through selection of all related changes, safe removal and branch selection. Use one combined candidate and one PR. Preserve unrelated changes. Resume an existing candidate at the first missing step.
2. Assess the complete impact since the last verified release, including already integrated changes whose OpenSpec files are gone. Inspect the public CLI, installed inventory and managed replacement. Choose patch for compatible fixes, minor for compatible additions and major for breaking production changes. Keep major zero in beta until promotion is requested. Honor an explicit compatible version. Require numeric X.Y.Z newer than main and npm latest, unused on npm and in remote tags.
3. At the package root run `pnpm version <version> --no-git-tag-version --no-git-checks` once. On resume reuse an already prepared matching version. Inspect the manifest and preserve unrelated pins and the lockfile graph.
4. Supply the selected version to CI's **Check the version** and **Validate and deliver**. Let the shared helper dogfood and validate the combined work once after versioning. Reuse that version after a failed check. For local preparation stop after validation and the diff.

## Integrate the release

Use CI's **Integrate through one protected PR** with the explicit release target. Before allowing merge, recheck availability and ensure the PR describes the automatic npm effect. If the base or head changes, re-evaluate the complete impact and version. Resolve a competing bump with a fresh compatible version within authorization or stop for an explicit version conflict. Repeat affected preparation and checks in the same PR. An unchanged merge cannot satisfy a release.

Require successful validation and storage of the inspected archive for the exact PR revision. Check artifact expiry with `gh api` before merge on delayed PRs. If missing or expired, suspend merge and rerun full validation while the PR is open. Use CI's **Verify the outcome** to obtain the merged SHA, head, base, validation and branch evidence. Defer cleanup until the following verification succeeds.

## Follow the integrated commit through npm

1. Use `gh run list --workflow publish.yml --event push --branch main --commit <sha>` for the exact integrated SHA. Follow it with `gh run watch <id> --exit-status` and inspect jobs using `gh run view <id> --json jobs,attempt,headSha,conclusion`. Record the run URL, ID and attempt. Follow that run through artifact selection, download, tag, upload and verification. Poll with backoff while it progresses. A missing run after bounded discovery, a skipped release job or another green run cannot establish delivery.
2. Read the delivery log with `gh run view <id> --attempt <attempt> --log`. Record the selected PR run, attempt and artifact ID. Match them to the successful `node.yml` validation of the merged head. Compare the SHA-512 from its inspection log to the verified download and the single `Integrity: sha512-...` line on the remote annotated `conventions-v<version>` tag. Confirm the tag targets the integrated commit. Confirm the run verified npm name, version, license, executable, registry integrity and downloaded archive bytes. For pending verification use the [read-only verifier](scripts/verify-published.mjs) from the exact candidate root with `RELEASE_VERSION`, `RELEASE_INTEGRITY` and `PNPM_CONFIG_REGISTRY=https://registry.npmjs.org/` taken from verified evidence.
3. On failure, cancellation or lost response inspect all prior attempts and current remote evidence. Automatically retry transient failures up to twice on the same commit with backoff, using `gh run rerun <id>` where safe. Every delivery attempt must use the same PR artifact. If its provenance, availability or integrity cannot be established, stop before tagging or uploading. Never rebuild, repack or rerun PR validation after merge to replace it. Reuse matching tags. Only retry an upload when registry absence and evidence of no upload or explicit rejection agree. Resolve authentication failures first. An accepted upload, availability timeout, missing evidence or uncertain outcome permits only read retries. A temporary 404 cannot justify another upload. The verifier makes up to six read attempts ten seconds apart. Preserve conflicting tags, identities or bytes and stop unsafe actions.
4. After confirming integration and matching tag, registry and downloaded bytes, finish CI's **Verify the outcome** and **Clean up the verified branch**. Supply the verified version and inspected SHA-512 integrity to both helpers. A skipped publication or unresolved registry response blocks cleanup. If a required control, conflicting evidence, account action or exhausted retries block progress, report completed effects, exact failure and safe resume point. Distinguish an accepted upload pending verification from a verified release. Never claim success from cancellation, a tag or an upload exit code alone.

Report the PR, validation attempt, artifact ID, merged SHA, delivery attempt, tag, integrity, npm version and each cleanup result. If a branch gained a commit during publication, keep it and report verified delivery with cleanup pending. Never rerun publication to fix cleanup.
