---
trigger:
  - Read when changing which resources installation may replace and which authored inputs it must preserve.
  - Read when creating or restoring default conventions from packaged templates.
  - Read when recognizing an installation, recovering missing or incomplete product skills, or replacing managed drift.
  - Read when retiring a managed skill during an upgrade.
  - Read when planning installation preflight, destination safety, or handling foreign and ambiguous collisions.
reviewedHash: '520c5d22ac8a2acaf9c93082a427ce58b37caac3f0039a940e46155ddbe423c2'
---

# Managed installation

- Preserve every byte of existing conventions, handwritten or foreign root instructions, local skills, lockfiles, unrelated files and Git state. Reinstall replaces managed skill trees, discarding local edits and obsolete files. Explicit repair targets missing, incomplete or outdated managed skills. For example, a missing required script makes a skill incomplete. Use reinstall to replace local edits in an otherwise current tree. Both operations synchronize an absent or Conventions-owned index when the final inputs are valid. Protected instructions or invalid inputs block index changes while allowing independent skill repairs.

- Recognize an installation by at least one product SKILL.md with the expected name, exact package identity in `generatedBy` and valid semantic version in `generatorVersion`. First installs accept missing or empty targets. Restore missing skills and entrypoints in recognized installations. A nonempty directory without an entrypoint requires a recognized sibling. Invalid entrypoint ownership at an active destination blocks installation. Never adopt foreign or ambiguous resources or add installation manifests, markers or configuration.

- Only `install` retires a former managed skill. Require the same ownership evidence at its original location, include removal in the preview and refresh active skills first. Keep the old entrypoint until its support files are gone so an interrupted removal can resume. For example, if only a verified `conventions-build` remains, treat the project as an upgrade and preserve deleted defaults. A matching directory name alone never authorizes deletion. Doctor checks and repairs only active skills.

- Determine installation state before writing. Only first installation and explicit repair create missing defaults. Identify project copies by exact `defaultConvention` values across the collection. Copy each missing template in full from the running package under `conventions/` at the relative path supplied by the package only when its destination is free and no other topic uses the filename. Never infer identity from a title or path, overwrite a convention, resolve duplicate claims or create a second copy at a different destination to bypass a conflict. For example, a template supplied at `rules/quality/testing.md` belongs at `conventions/rules/quality/testing.md`. Forcing it into the topic used by earlier defaults would change its declared destination.

- Run a read-only preflight before any writes. Verify roles, inputs, paths, destinations and the integrity of all canonical package resources. Reject symlinks, special files, path escapes, ambiguous collisions and filenames that collide after case and Unicode normalization.

- Accept hard-linked regular files only when reading the running CLI's bundled skills and default templates. Install independent copies. Reject hard links in project destinations even during preview. For example, a bundled script may share storage with a package manager's store. Linking the project copy would let local edits change the shared script.

For example, in a recognized installation with a missing skill and a deleted default, rerunning `install` restores the skill and reports the missing agreement. Only `doctor --fix` restores that agreement. A handwritten SKILL.md with another identity at the skill destination blocks all writes even with a recognized sibling.
