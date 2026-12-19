---
trigger:
  - Read when changing package boundaries, package or binary identity, or workspace structure.
  - Read when changing declared Node.js lines, direct dependency pins, or dependency metadata.
  - Read when deciding which canonical and derived resources belong in the public package.
---

# Workspace identity

- The repository root is the single public npm package, with one lockfile and no workspace orchestration. Keep the `@devel-solid/conventions` package and `conventions` binary, package tags, declared Node.js lines, and dependency pins unless a required implementation change justifies an update. Publish only the reviewed package inventory.

For example, adding a convention skill changes the package resources. Keep its source under `skills/` with shared processing and identity under `src/` and include only its derived distribution in the package; making the root public does not justify shipping installed project skills or local release tooling. A required runtime change must update the actual package contract rather than silently changing a dependency pin.
