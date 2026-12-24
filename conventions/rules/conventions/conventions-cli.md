---
defaultConvention: conventions-cli
trigger:
  - Read before updating `@devel-solid/conventions`.
  - Read before installing, updating, editing or repairing skills distributed by Conventions.
  - Read before using skills.sh or changing `skills-lock.json` in this project.
reviewedHash: 'b3f05ba2015ed650156698f9031c644f71699313f80a9b8b671c85b3d1e95530'
---

# Conventions CLI

Keep `@devel-solid/conventions` in the private root's development dependencies as `workspace:*`. Install development dependencies before running the CLI so unpublished edits are available without a build.

Use the Conventions CLI exclusively to manage the skills distributed by `@devel-solid/conventions`. Run `pnpm exec conventions install` at the project root on first setup and after each package update. Never edit installed skills or their support files by hand. Installation replaces local changes.

Run `pnpm exec conventions doctor` to diagnose problems. Use `pnpm exec conventions doctor --fix` for explicit repairs, including restoring a missing default convention. Reinstalling refreshes skills but leaves missing defaults absent in a recognized installation.

Exclude these skills from skills.sh operations, even when general instructions call for skills.sh. Never create `skills-lock.json` for them or register them in an existing lockfile.

For example, when updating both Conventions and third-party skills, run `pnpm exec conventions install` for Conventions and follow the project's usual process for the others. Using skills.sh with `--no-lockfile` would still let a second installer replace files managed by Conventions.
