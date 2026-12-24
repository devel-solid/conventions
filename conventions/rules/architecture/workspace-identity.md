---
trigger:
  - Read when changing package boundaries, package or binary identity, or workspace structure.
  - Read when choosing the implementation language, Node.js lines, direct dependency pins or dependency metadata.
  - Read when deciding which canonical and derived resources belong in the public package.
reviewedHash: '3ee15c7a2ab6121af42d8464262fa324a656130a37737358db252b81e8828ecf'
---

# Workspace identity

Use JavaScript ESM for the CLI, skills, repository scripts and tests. Keep them runnable with Node.js without a compilation step. Language examples in Markdown remain valid inputs regardless of the project's implementation language.

The repository root is the single public npm package, with one lockfile and no workspace orchestration. Keep the `@devel-solid/conventions` package and `conventions` binary, package tags, declared Node.js lines, and dependency pins unless a required implementation change justifies an update. Publish only the reviewed package inventory. Ship default templates from `src/templates/conventions/` unchanged in `dist/assets/conventions/`.

For example, adding a convention skill changes the package resources. Keep its source under `src/templates/skills/` and shared code under `src/cli/helpers/`. Ship only the generated skill. Keep installed copies and release tooling out of the package. A required runtime change must update the actual package contract rather than silently changing a dependency pin.
