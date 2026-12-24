---
trigger:
  - Read when naming, adding, moving or discovering tests for the CLI, skills or repository scripts.
  - Read when selecting test boundaries, injected adapters, or fixtures for filesystem, Git, npm, and archive behavior.
  - Read when considering subprocess, installation, network, integration, or end-to-end coverage.
reviewedHash: '107702e44b66945e5cecf59e48c12836416a1f93784078a45bdab50f19c6db22'
---

# Unit test boundaries

For each JavaScript module with tests, keep its cases in one matching `*.test.mjs` file. Preserve the relative directories and basename under the corresponding test root. This rule does not require tests for every module.

- Mirror `src/cli/` under `src/tests/cli/`.
- Mirror `src/templates/skills/<name>/` under `src/tests/skills/<name>/`, including `scripts/`.
- Mirror `scripts/` under `scripts/tests/`.

For example, put argument parsing tests for `src/cli/cli.mjs` in `src/tests/cli/cli.test.mjs`, even when the arguments name a command. Put tests of `src/cli/commands/install.mjs` in `src/tests/cli/commands/install.test.mjs`. Grouping both in `commands.test.mjs` hides which module owns each case.

Keep tests and fixtures in the source checkout only. Give shared fixtures plain `.mjs` filenames. Tests of resources such as Markdown examples or workflow files may use descriptive names. Use small inputs and injected adapters. For example, supply archive bytes to a parser or model an incomplete installation in memory. Never spawn tools or run a disposable installation for these units.

Run each authored suite once through `pnpm run dev:test`. Require a nonempty suite for each product skill. Reject tests at the checkout root or inside a distributed skill. Scanning the entire checkout would also run generated copies and unrelated skills.

Only repository command tests in `scripts/tests/commands/<namespace>/` and dispatch tests in `scripts/tests/run.test.mjs` may use subprocesses. Exercise the registered package script with isolated fixtures, controlled environment and fake external tools. Check observable output, status and side effects. For example, simulate failed validation and assert that the pre-push hook blocks the update. Never import commands, recurse into the full gate or touch the developer's checkout.

Exclude live CLI, Git and npm operations, network, installation, delivery, integration and end-to-end suites, including opt-in variants.
