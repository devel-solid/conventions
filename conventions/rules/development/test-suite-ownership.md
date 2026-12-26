---
trigger:
  - Read when naming or moving tests and fixtures for product code or automation.
  - Read when assigning cases to their owning suites or removing duplicate coverage.
  - Read when checking test coverage for individual product skills.
reviewedHash: '818ccc7850403fba677bd98acd555e099f58c8b239fc3f899c0d738d18667e2d'
---

# Test suite ownership

For each tested JavaScript module, keep its cases together in one `*.test.mjs` file. Mirror the path from the repository root under `tests/`, including `src/` or `tooling/`. This does not require tests for every module.

For example, test CLI parsing in `tests/src/cli.test.mjs` even when an argument names a command. Test installation in `tests/src/commands/install.test.mjs`. Test `tooling/utils/modules.mjs` in `tests/tooling/utils/modules.test.mjs` even when the repository check calls it.

Test shared behavior with its owning module. Keep cases for distinct consumer decisions. For example, exercise standalone validation and synchronization in utils. In the CLI, test which changes install plans and how doctor reports findings.

Use descriptive names for resource tests and identify the resource with a leading `// Resource test: …` comment when no JavaScript module matches. Keep setup, hook and workflow resource tests under `tests/tooling/`. Give fixtures plain `.mjs` names. Keep tests and fixtures out of production modules, bundles, installed skills and published archives.

Require at least one `*.test.mjs` under `tests/src/skills/<name>/` for each product skill. For example, test `src/skills/conventions-write/scripts/lib/index.mjs` in `tests/src/skills/conventions-write/scripts/lib/index.test.mjs`. A passing suite in `tests/src/utils/` cannot establish coverage for Write.
