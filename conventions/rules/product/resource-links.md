---
trigger:
  - Read when writing skill or convention links, resource paths, or executable workflow examples.
  - Read when moving bundled support or checking that every transitive reference remains portable and resolvable.
  - Read when interpreting encoded paths, fragment and query delimiters, or directory targets.
reviewedHash: '10930e0ccf63930a28ede7b6579f9600e5e106c97d5ef84c073ab4ab1fa931c2'
---

# Resource links

Normalize paths before classification. Reject active links from conventions to other conventions or skills, and from skills to conventions or other skills, including directories, entrypoints, scripts and support. Links in blockquotes are active. Allow plain identities, self anchors, bundled relative support and discovery links in root instructions.

Resolve each skill's executable support inside its directory. All transitive references must survive moving the complete directory. For example, a shipped example index still fails if its link to `references/cases/corrected.md` has no bundled target. Reject active `file:` links in skill Markdown even for local support. A trailing slash requires a bundled directory.

Split raw query and fragment delimiters before decoding. In `references/notes%23release.md#example`, `%23` belongs to the filename `notes#release.md` and the raw `#` starts the fragment `example`.

Reject fixed foreign resource paths in executable examples. Skills may use their own relative support and verified public product input contracts. Discover other skills by identity. Never require machine-specific paths or unshipped repository files.

Check shell, console, JavaScript, TypeScript and Python fences in both conventions and skills. Only skill Markdown also checks command-shaped inline code and paragraph lines. A plain path mention is prose. A fixed foreign script command fails in a shell fence. Use `text` for an intentionally invalid command and `markdown` for a literal document.
