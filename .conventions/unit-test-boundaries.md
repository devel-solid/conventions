---
trigger:
  - Read when adding, moving or discovering product, skill, helper or command tests.
  - Read when selecting test boundaries, injected adapters, or fixtures for filesystem, Git, npm, and archive behavior.
  - Read when considering subprocess, installation, network, integration, or end-to-end coverage.
reviewedHash: '107702e44b66945e5cecf59e48c12836416a1f93784078a45bdab50f19c6db22'
---

# Unit test boundaries

Keep tests with their owner. Place CLI and engine units in `src/tests/cli/` and `src/tests/engine/`, helper units in `scripts/tests/helpers/`, and each exported skill's units in `skills/<name>/scripts/tests/`. Ship skill tests with their fixtures so each suite runs independently with Node.js. Use small inputs and injected adapters. For example, supply archive bytes to a parser or model an incomplete installation in memory. Never spawn tools or run a disposable installation for these units.

Run each authored suite once through `pnpm run dev:test`. Reject missing or empty suites and a `tests/` directory directly at the root of the checkout or an exported skill. Scanning the entire checkout would also run generated copies and unrelated skills.

Only repository command tests in `scripts/tests/commands/<namespace>/` may use subprocesses. Exercise the registered package script with isolated fixtures, controlled environment and fake external tools. Check observable output, status and side effects. For example, simulate failed validation and assert that the pre-push hook blocks the update. Never import commands, recurse into the full gate or touch the developer's checkout.

Exclude live CLI, Git and npm operations, network, installation, delivery, integration and end-to-end suites, including opt-in variants.
