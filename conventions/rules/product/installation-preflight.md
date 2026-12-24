---
trigger:
  - Read when planning installation preflight, destination safety, or handling foreign and ambiguous collisions.
  - Read when handling links in bundled resources or project destinations, including previews.
reviewedHash: 'fbe9843a0bd20e7d9db8918fe6dda425a3f5df0a2fb4ce1fdaede226a3e8feb2'
---

# Installation preflight

- Run a read-only preflight before any writes. Verify roles, inputs, paths, destinations and the integrity of all canonical package resources. Reject symlinks, special files, path escapes, ambiguous collisions and filenames that collide after case and Unicode normalization.

- Accept hard-linked regular files only when reading the running CLI's bundled skills and default templates. Install independent copies. Reject hard links in project destinations even during preview. For example, a bundled script may share storage with a package manager's store. Linking the project copy would let local edits change the shared script.
