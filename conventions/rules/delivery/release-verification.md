---
trigger:
  - Read before selecting a release identity or verifying the base, tag and npm archive.
  - Read when comparing the public package across revisions or selecting an approved artifact for publication.
  - Read when recovering the original identity and archive of an incomplete release.
  - Read when verifying npm latest or assessing a missing or expired PR artifact after publication.
reviewedHash: 'a39a54dd2d12fb882c440a4c1df45c52ce86e1a85b4c9e337d524103a9a80cea'
---

# Release verification

Before advancing, verify the current base against the latest published version, annotated tag and package integrity. Choose unused identities from current state. Preserve published versions, tags, history and authored inputs, including during beta.

Require the current checkout to contain a single public package at the root named `@devel-solid/conventions`. For historical evidence, inspect the tracked root and direct package manifests independently in each revision. Require a unique public identity and report the revision on failure. For example, an earlier commit can have the published manifest at a different path. Looking up the head path twice could miss the base version.

Use `pnpm --silent release:versions BASE VERSION --head SHA` to verify the committed candidate before pushing or reusing a PR. Use `pnpm --silent release:check-merge PR BASE HEAD VERSION` to wait for checks and refresh eligibility, availability and artifact evidence immediately before the merge decision. A successful check on an earlier head cannot approve a new revision.

Build the root explicitly and pack it during PR validation. Publish the exact inspected archive after verifying its identity and bytes. A fresh build of the same version cannot establish that the approved bytes reached npm.

Bind each annotated `conventions-v<version>` tag to the integrated commit, archive integrity, PR revisions, validation attempt and artifact identity. Require `pnpm ci:verify` to confirm registry metadata, including that `latest` points to the candidate version, downloaded bytes and the remote tag. If `latest` still points to the previous version, repeat the read without uploading again.

Recover an incomplete release with its original version and archive. If only the final verification failed, a missing or expired PR artifact permits read-only recovery when the annotated tag, integrated revision and original successful PR validation agree. Check any retained artifact metadata, npm identity and `latest`, then verify the downloaded npm bytes against both the recorded package integrity and the GitHub artifact digest. Conflicting evidence blocks confirmation. This exception never authorizes another upload. An upload still requires the original, unexpired inspected artifact.

For a local registry check outside CI, run `pnpm ci:verify --registry-only` from the candidate checkout with `RELEASE_VERSION`, the inspected `RELEASE_INTEGRITY` and `PNPM_CONFIG_REGISTRY=https://registry.npmjs.org/`. This read alone cannot prove delivery or authorize another upload. In CI, always verify the remote tag as well.

Keep `pnpm --silent release:verify PR BASE HEAD VERSION` read-only. Reserve `pnpm --silent release:cleanup BRANCH PR BASE HEAD VERSION` for an authorized dedicated branch after verifying delivery and ownership. If cleanup stops midway, recheck evidence and resume only pending work.
