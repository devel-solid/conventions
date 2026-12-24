---
trigger:
  - Read before selecting a release identity or verifying the base, tag and npm archive.
  - Read when comparing the public package across revisions or selecting a workspace artifact for publication.
  - Read when changing workflow job or step names or checking evidence from past publication attempts.
  - Read when recovering an incomplete publication or updating the global CLI after publication.
reviewedHash: '0cef9e4465e3d3e482e143c40ef3428b8bbad28c6bb3db09d6668ae7902ca4ac'
---

# Release verification

Before advancing, verify the current base against the latest published version, annotated tag and package integrity. Choose unused identities from current state. Preserve published versions, tags, history and authored inputs, including during beta.

Require exactly one public `@devel-solid/conventions` in each revision being compared. Use pnpm to select it by name in the checkout. For historical revisions, inspect the tracked manifests at each commit. For example, a base can contain a public root package and its successor a private root with a public workspace member. Reading the current package path in both revisions would lose the base version.

Pack only the CLI in PR validation. Publish the exact inspected archive after verifying its identity and bytes. A fresh build of the same version cannot establish that the approved bytes reached npm.

Bind each annotated `conventions-v<version>` tag to the integrated commit, archive integrity, PR revisions, validation attempt and artifact identity. Recover an incomplete release with its original version and archive.

Treat workflow labels as evidence for recovery. Share the names as primitive constants and test them against the actual workflow YAML. Require one matching job for each of PR validation, planning and publication in its workflow. Within the publication job, require one matching step each for download, tag preparation, upload, rejection and verification.

Preserve historical names when interpreting past attempts. For example, renaming `Upload if authorized` while leaving the command intact can hide a previous upload. Reject missing, renamed or duplicate evidence and block another upload while the outcome remains ambiguous.

Confirm the published bytes before automatically updating the global CLI. Keep a current or newer installation. If the local update fails, the verified release remains intact.
