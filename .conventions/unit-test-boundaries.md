---
trigger:
  - Read when adding or moving product, helper or command tests.
  - Read when selecting test boundaries, injected adapters, or fixtures for filesystem, Git, npm, and archive behavior.
  - Read when considering subprocess, installation, network, integration, or end-to-end coverage.
---

# Unit test boundaries

Keep lightweight product units in `tests/unit/` and direct helper units in `scripts/tests/helpers/`. Use small inputs and injected adapters. For example, supply archive bytes to a parser or model an incomplete installation in memory. Never spawn tools or run a disposable installation for these units.

Only repository command tests in `scripts/tests/commands/<namespace>/` may use subprocesses. Exercise the registered package script with isolated fixtures, controlled environment and fake external tools. Check observable output, status and side effects. For example, simulate failed validation and assert that the pre-push hook blocks the update. Never import commands, recurse into the full gate or touch the developer's checkout.

Exclude live CLI, Git and npm operations, network, installation, delivery, integration and end-to-end suites, including opt-in variants.
