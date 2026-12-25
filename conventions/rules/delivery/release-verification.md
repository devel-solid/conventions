---
trigger:
  - Read before selecting a release identity or verifying the base, tag and npm archive.
  - Read when comparing the public package across revisions or selecting a workspace artifact for publication.
  - Read when recovering the original identity and archive of an incomplete release.
reviewedHash: 'f891afd5b70ffdcd1d3b9cd0d34ccd477a1f84b1ef15b99c7ba26a28634f32cf'
---

# Release verification

Before advancing, verify the current base against the latest published version, annotated tag and package integrity. Choose unused identities from current state. Preserve published versions, tags, history and authored inputs, including during beta.

Require a private workspace root distinct from the CLI. Exactly one direct member under `packages/*` must claim the name `@devel-solid/conventions` and it must be public. Use pnpm to select it by name in the checkout. Inspect tracked manifests independently in each Git revision and identify the revision on failure. For example, a member can change directories between the base and head commits. Looking up the head path twice could miss the base version.

Pack only the CLI in PR validation. Publish the exact inspected archive after verifying its identity and bytes. A fresh build of the same version cannot establish that the approved bytes reached npm.

Bind each annotated `conventions-v<version>` tag to the integrated commit, archive integrity, PR revisions, validation attempt and artifact identity. Recover an incomplete release with its original version and archive.
