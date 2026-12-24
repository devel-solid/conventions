---
trigger:
  - Read when naming or moving tests and fixtures within a workspace package.
  - Read when assigning cases to their owning suites or removing duplicate coverage.
  - Read when checking test coverage for individual product skills.
reviewedHash: '818ccc7850403fba677bd98acd555e099f58c8b239fc3f899c0d738d18667e2d'
---

# Test suite ownership

For each tested JavaScript module in a package's `src/`, put its cases in one `*.test.mjs` file under that package's `tests/`. Mirror the relative directories and basename. This does not require tests for every module.

For example, in the CLI package, test argument parsing in `tests/cli.test.mjs` even when an argument names a command. Test `src/commands/install.mjs` in `tests/commands/install.test.mjs` and `src/utils/assembly.mjs` in `tests/utils/assembly.test.mjs`. Grouping them in `commands.test.mjs` hides their owners. In tooling, test `src/utils/modules.mjs` in `tests/utils/modules.test.mjs` even when the repository check calls it.

Test shared behavior in the package that owns it. Keep cases for distinct consumer decisions. For example, exercise standalone validation and synchronization in utils. In the CLI, test which changes install plans and how doctor reports findings.

Use descriptive names for resource tests such as Markdown examples and workflow files. Identify the resource with a leading `// Resource test: …` comment when there is no matching JavaScript module. Give fixture modules plain `.mjs` names. Keep fixtures local or use a declared testing interface. Never reach into another package's tests. Keep tests and fixtures out of bundles, installed skills and published archives.

In the skills package, require at least one `*.test.mjs` under `tests/skills/<name>/` for each product skill. For example, test `src/skills/conventions-write/scripts/lib/index.mjs` in `tests/skills/conventions-write/scripts/lib/index.test.mjs`. A passing suite in `tests/utils/` cannot establish coverage for Write.
