---
trigger:
  - Read before selecting a release identity or verifying the base, tag and npm archive.
  - Read when comparing the public package across revisions or selecting an approved artifact for publication.
  - Read when recovering the original identity and archive of an incomplete release.
reviewedHash: 'f891afd5b70ffdcd1d3b9cd0d34ccd477a1f84b1ef15b99c7ba26a28634f32cf'
---

# Release verification

Before advancing, verify the current base against the latest published version, annotated tag and package integrity. Choose unused identities from current state. Preserve published versions, tags, history and authored inputs, including during beta.

Require the current checkout to contain a single public package at the root named `@devel-solid/conventions`. For historical evidence, inspect the tracked root and direct package manifests independently in each revision. Require a unique public identity and report the revision on failure. For example, an earlier commit can have the published manifest at a different path. Looking up the head path twice could miss the base version.

Use `pnpm --silent tools publish versions BASE VERSION --head SHA` to verify the committed candidate before pushing or reusing a PR. Use `pnpm --silent tools publish check-merge PR BASE HEAD VERSION` to wait for checks and refresh eligibility, availability and artifact evidence immediately before the merge decision. A successful check on an earlier head cannot approve a new revision.

Build the root explicitly and pack it during PR validation. Publish the exact inspected archive after verifying its identity and bytes. A fresh build of the same version cannot establish that the approved bytes reached npm.

Bind each annotated `conventions-v<version>` tag to the integrated commit, archive integrity, PR revisions, validation attempt and artifact identity. Require `pnpm tools ci verify` to confirm registry metadata, downloaded bytes and the remote tag. Recover an incomplete release with its original version and archive.

For a local registry check outside GitHub Actions, run `pnpm tools ci verify --registry-only` from the candidate checkout with `RELEASE_VERSION`, the inspected `RELEASE_INTEGRITY` and `PNPM_CONFIG_REGISTRY=https://registry.npmjs.org/`. This read alone cannot prove delivery or authorize another upload.

Keep `pnpm --silent tools publish verify PR BASE HEAD VERSION` read-only. Reserve `pnpm --silent tools publish cleanup BRANCH PR BASE HEAD VERSION` for an authorized dedicated branch after verifying delivery and ownership. If cleanup stops midway, recheck evidence and resume only pending work.
