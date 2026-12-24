---
trigger:
  - Read when writing skill or convention links or resource paths.
  - Read when moving bundled support or checking that every transitive reference remains portable and resolvable.
  - Read when interpreting encoded paths, fragment and query delimiters, or directory targets.
reviewedHash: '6401cff2ad77bcf4d96fa372e02e8bf64a169cd09c729dd2902f9bac4b5f03dc'
---

# Resource links

Normalize paths before classification. Reject active links from conventions to other conventions or skills, and from skills to conventions or other skills, including directories, entrypoints, scripts and support. Links in blockquotes are active. Allow plain identities, self anchors, bundled relative support and discovery links in root instructions.

Resolve each skill's executable support inside its directory. All transitive references must survive moving the complete directory. For example, a shipped example index still fails if its link to `references/cases/corrected.md` has no bundled target. Reject active `file:` links in skill Markdown even for local support. A trailing slash requires a bundled directory.

Split raw query and fragment delimiters before decoding. In `references/notes%23release.md#example`, `%23` belongs to the filename `notes#release.md` and the raw `#` starts the fragment `example`.
