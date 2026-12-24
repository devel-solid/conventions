---
trigger:
  - Read before selecting a release identity or verifying the base, tag and npm archive.
  - Read when comparing the public package across revisions or selecting a workspace artifact for publication.
  - Read when recovering the original identity and archive of an incomplete release.
reviewedHash: 'f891afd5b70ffdcd1d3b9cd0d34ccd477a1f84b1ef15b99c7ba26a28634f32cf'
---

# Release verification

Before advancing, verify the current base against the latest published version, annotated tag and package integrity. Choose unused identities from current state. Preserve published versions, tags, history and authored inputs, including during beta.

Require exactly one public `@devel-solid/conventions` in each revision being compared. Use pnpm to select it by name in the checkout. For historical revisions, inspect the tracked manifests at each commit. For example, a base can contain a public root package and its successor a private root with a public workspace member. Reading the current package path in both revisions would lose the base version.

Pack only the CLI in PR validation. Publish the exact inspected archive after verifying its identity and bytes. A fresh build of the same version cannot establish that the approved bytes reached npm.

Bind each annotated `conventions-v<version>` tag to the integrated commit, archive integrity, PR revisions, validation attempt and artifact identity. Recover an incomplete release with its original version and archive.
