---
trigger:
  - Read when changing which resources installation may replace and which authored inputs it must preserve.
  - Read when recognizing an installation, recovering missing product skills, or replacing managed drift.
  - Read when planning installation preflight, destination safety, or handling foreign and ambiguous collisions.
reviewedHash: '520c5d22ac8a2acaf9c93082a427ce58b37caac3f0039a940e46155ddbe423c2'
---

# Managed installation

- Install preserves every byte of authored conventions and root AGENTS.md, including handwritten instructions. It requires neither valid conventions nor index ownership. Protect local skills, unrelated files and Git state. Reinstall replaces managed skill trees, discarding local edits and obsolete files.

- Recognize an installation by at least one product SKILL.md with the expected name, exact package identity in `generatedBy` and valid semantic version in `generatorVersion`. First installs accept missing or empty targets. Restore missing skills and entrypoints in recognized installations. A nonempty directory without an entrypoint requires a recognized sibling. Invalid entrypoint ownership always blocks installation. Never adopt foreign or ambiguous resources or add installation manifests, markers or configuration.

- Run a read-only preflight before any writes. Verify roles, inputs, paths, destinations and the integrity of all canonical package resources. Reject symlinks, special files, path escapes, ambiguous collisions and filenames that collide after case and Unicode normalization.

- Accept hard-linked regular files only when reading the running CLI's bundled product skills. Install independent copies. Reject hard links in project destinations even during preview. For example, a bundled script may share storage with a package manager's store. Linking the project copy would let local edits change the shared script.

- Sync and check may validate authored conventions. Preserve their bytes, edits and deletions. Build must validate authored inputs before writing the index.

For example, repair a missing refactoring skill in a recognized installation without touching conventions or root instructions. A handwritten SKILL.md with another identity at that destination blocks all writes even with a recognized sibling.
