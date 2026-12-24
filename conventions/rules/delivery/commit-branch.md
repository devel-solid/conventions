---
trigger:
  - Read before choosing or creating a branch for a change.
  - Read before creating or amending a commit, even for local work.
reviewedHash: 'ae352d18070b0cd9cc40b8b71c9c0291d8b7277c926387f89a9ba1c47ce6c726'
---

# Commit branch

Never create or amend a commit on `main`. When starting from `main`, create and switch to a dedicated branch before the first commit. Reuse that branch for subsequent commits on the same work.

Before each commit, verify the active branch with `git branch --show-current`. Stop if you cannot confirm the intended work branch is active.

For example, if a fix is already staged on `main`, switch to a new branch before committing it. Creating the branch afterward leaves the commit on `main`.
