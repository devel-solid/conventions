---
trigger:
  - Read before choosing or creating a branch for a change.
  - Read before staging changes, creating a commit or amending one, even for local work.
---

# Branches and commits

Never create or amend a commit on `main`. When starting from `main`, create and switch to a dedicated branch before the first commit. Reuse that branch for subsequent commits on the same work.

Before each commit, verify the active branch with `git branch --show-current`. Stop if you cannot confirm the intended work branch is active. Review the staged diff and commit only the requested changes. Keep independent changes in separate commits unless the user explicitly asks to combine them.

For example, if a fix is already staged on `main`, switch to a new branch before committing it. Creating the branch afterward leaves the commit on `main`.
