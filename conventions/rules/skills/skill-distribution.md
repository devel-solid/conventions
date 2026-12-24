---
trigger:
  - Read when changing the skills package, its assembly interface or the CLI's bundled skill inventory.
  - Read when verifying shared bundle options, production inputs and external imports in emitted files.
  - Read when locating canonical skill sources or deciding which files belong in a skill tree.
  - Read when adding runtime prerequisites or checking that distributed skills run offline with their complete support.
  - Read before loading a skill runtime or diagnosing missing or mismatched support.
reviewedHash: '46c2a70cc63cde76e06e67fa67931d2fa7ee10de49b114b42a1cb3ecb839d7a8'
---

# Skill distribution

Distribute all product skills together. Each skill runs its own operations offline with Node.js and project inputs alone. Ship its instructions, scripts, runtime, notices and required examples. Exclude tests, fixtures and test-only dependencies from bundles, archives and managed copies. Never rely on sibling skills, checkout files, package scripts, a global CLI, a compiler, Git, downloads or dependency installation.

The skills package owns canonical sources under `packages/skills/src/skills/<name>/`, their support inventory and assembly. Discover skills only in that collection. Require exactly the declared directories there. For example, adding a package check under `src/scripts/` leaves discovery unchanged. Putting that file directly in `src/skills/` must fail the inventory check.

Consume the exported `buildSkills` operation by package name. It supplies complete trees of skill-relative paths and bytes. Keep knowledge of individual support files inside the skills package. Bundle only the shared code each skill needs. Use the same bundle checks as the CLI to reject test files, fixtures and imports of `node:test` or its subpaths, even through another module. Reject external package imports in emitted code. A Node.js built-in can remain external. Check skill ownership separately and reject transitive imports from another skill.

Declare Node.js support in the CLI package engines. Stamp `metadata.generatedBy` and `metadata.generatorVersion` during assembly using the public CLI name and version. The private skills package has its own version. Using it for provenance would make an installation appear stale when the two versions differ.

The CLI ships its own engine and the supplied trees under `dist/assets/skills/<name>/`. Keep repository-only skills such as `conventions-publish` out of the archive. Check safe paths, the skill's stamped entry and its runtime digest before loading. Report missing or mismatched support with the affected path and repair guidance.

Verify transitive links and exercise each generated skill in isolation. Reject test files during archive inspection even when they also appear in the build output.
