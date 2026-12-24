---
trigger:
  - Read when changing canonical skill templates, asset assembly, or the packaged executable and support inventory.
  - Read before editing, replacing, or otherwise changing an installed managed skill copy.
  - Read when installing or refreshing managed skill copies from the checkout CLI.
  - Read when adding runtime prerequisites or checking that distributed skills run offline with their complete support.
reviewedHash: 'a7ff6da2b30b02ec77f05a3a7211c1f25eab22f3259bb26a02c24de2cc722d35'
---

# Skill distribution

Distribute all product skills together. Each skill runs its own operations offline with Node.js and project inputs alone. Ship its instructions, scripts, runtime, notices and required examples. Exclude tests, fixtures and test-only dependencies from bundles, archives and managed copies. Never rely on sibling skills, checkout files, package scripts, a global CLI, a compiler, Git, downloads or dependency installation.

Build `src/templates/skills/<name>/` into `dist/assets/skills/<name>/`. Install independent copies under `.agents/skills/<name>/`. Bundle only the shared code each skill needs. Reject misplaced tests and fixtures during assembly. The CLI uses its own packaged engine. Keep repository-only skills such as `conventions-publish` out of the package.

Declare Node.js support in package engines. Stamp `metadata.generatedBy` and `metadata.generatorVersion` from the package name and version during assembly. Check safe paths, the skill's stamped entry and its runtime digest before loading. Report missing or mismatched support with the affected path and repair guidance.

Refresh and version the root copies through the checkout CLI. For example, fix a broken example link in the canonical source, rebuild and refresh. Editing a managed copy loses the fix on reinstall. Never substitute links, proxies or another implementation for generated files. Verify transitive links and exercise each generated skill in isolation. Reject test files during archive inspection even when they also appear in the build output.
