---
defaultConvention: conventions-cli
trigger:
  - Read before updating `@devel-solid/conventions`.
  - Read before installing, refreshing or repairing skills distributed by Conventions.
  - Read before using skills.sh or changing `skills-lock.json` in this project.
---

# Conventions CLI

Use `conventions install` at the project root as the sole installer for every skill distributed by `@devel-solid/conventions`. Run it after updating the package. The running CLI supplies the complete set of skills and support files for its version.

Exclude these skills from skills.sh operations, even when general instructions call for skills.sh. Never create `skills-lock.json` for them or register them in an existing lockfile.

For example, when updating both Conventions and third-party skills, run `conventions install` for Conventions and follow the project's usual process for the others. Using skills.sh with `--no-lockfile` would still let a second installer replace files managed by Conventions.
