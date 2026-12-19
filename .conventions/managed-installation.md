---
trigger:
  - Read when changing which resources installation may replace and which authored inputs it must preserve.
  - Read when recognizing an installation, recovering missing product skills, or replacing managed drift.
  - Read when planning installation preflight, destination safety, or handling foreign and ambiguous collisions.
---

# Managed installation

- Authored conventions, local skills, unrelated files, and Git state are protected inputs. Installation preserves all convention and root AGENTS.md bytes, without requiring valid convention content or index ownership. Sync and check may validate conventions while preserving their bytes, including authored edits and deletions. Repeat installation replaces managed skill trees and removes obsolete skill files without merging edits.

- Recognize an existing installation from at least one product SKILL.md with its matching name, exact generatedBy package identity, and valid semantic generatorVersion. Install can recover missing siblings and entrypoints in a recognized set. First installation accepts missing or empty target directories. A nonempty tree without an entrypoint requires a recognized sibling. A present entrypoint with invalid ownership always blocks installation. Preserve foreign or ambiguous resource content rather than adopting it. Do not add installation manifests, markers, or configuration.

- Validate roles, inputs, paths, source integrity, and collisions before mutation. Reject symbolic links, special files, path escapes, and filename collisions after case and Unicode normalization. Preserve unmarked handwritten root instructions and unrelated paths.

- Accept regular files with multiple hard links only when reading the running CLI's bundled product skills. Install independent copies and reject hard-linked files in project destinations, even during preview. For example, a bundled script may share storage with a package manager's store. Linking the project copy to that same file would let a local edit change the shared script.

- Treat validation as read-only preflight. Installation plans use complete canonical package resources and check their integrity and safe destinations independently of authored convention content or root index ownership. Build operations validate authored inputs before index writes. Edited recognized managed copies are drift to replace; authored resources remain authoritative. Ambiguous unmanaged collisions block the affected operation before writes.

For example, repairing a recognized installation restores a missing refactoring skill and preserves every authored convention and root instruction byte. If that target already contains a handwritten SKILL.md with another identity, reject the collision before writes. A matching package stamp on one existing product skill authorizes recovery of missing siblings, not adoption of a foreign entrypoint.
