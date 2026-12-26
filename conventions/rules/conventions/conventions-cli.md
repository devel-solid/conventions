---
defaultConvention: conventions-cli
trigger:
  - Read before updating `@devel-solid/conventions`.
  - Read before installing, updating, editing or repairing skills distributed by Conventions.
  - Read before using skills.sh or changing `skills-lock.json` in this project.
reviewedHash: 'b3f05ba2015ed650156698f9031c644f71699313f80a9b8b671c85b3d1e95530'
---

# Conventions CLI

This repository is the source of `@devel-solid/conventions`. Install development dependencies before running `node src/cli.mjs` from the root so unpublished edits are available without a build. Consumers that install the published package use `pnpm exec conventions` instead.

Use the Conventions CLI exclusively to manage the skills distributed by `@devel-solid/conventions`. Use `node src/cli.mjs install` to install from source or `pnpm tools repository dogfood` to build and refresh the checkout from the bundled CLI. The root `./install` prepares the development environment and leaves managed skills untouched. Never edit installed skills or their support files by hand. Installation replaces local changes.

Run `node src/cli.mjs doctor` to diagnose problems. Use `node src/cli.mjs doctor --fix` for explicit repairs, including restoring a missing default convention. Reinstalling refreshes skills but leaves missing defaults absent in a recognized installation.

Exclude these skills from skills.sh operations, even when general instructions call for skills.sh. Never create `skills-lock.json` for them or register them in an existing lockfile.

For example, when updating both Conventions and third-party skills, run `pnpm tools repository dogfood` for Conventions and follow the project's usual process for the others. Using skills.sh with `--no-lockfile` would still let a second installer replace files managed by Conventions.
