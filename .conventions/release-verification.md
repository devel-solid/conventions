---
trigger:
  - Read before selecting a release identity or verifying the base, tag and npm archive.
  - Read when recovering an incomplete publication or updating the global CLI after publication.
reviewedHash: '0cef9e4465e3d3e482e143c40ef3428b8bbad28c6bb3db09d6668ae7902ca4ac'
---

# Release verification

Before advancing, verify the current base against the latest published version, annotated tag and package integrity. Choose unused identities from current state. Preserve published versions, tags, history and authored inputs, including during beta.

Bind each annotated `conventions-v<version>` tag to the integrated commit, archive integrity, PR revisions, validation attempt and artifact identity. Recover an incomplete release with its original version and archive.

Confirm the published bytes before automatically updating the global CLI. Keep a current or newer installation. If the local update fails, the verified release remains intact.
