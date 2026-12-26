---
trigger:
  - Read when discovering or running unit tests.
  - Read when selecting test boundaries, injected adapters or fixtures for filesystem, Git, npm and archive behavior.
  - Read when considering subprocess, installation, network, integration or end-to-end coverage.
reviewedHash: '0ab03a8f1b91235a439d79ac3c013bd3781b8df609822a8ff5ad4face6dc92b0'
---

# Unit test boundaries

Run each authored suite once from source with `pnpm dev:test`. Limit discovery to root `tests/**/*.test.mjs`. Use small inputs and injected adapters, such as supplying bytes to an archive parser.

Allow subprocesses only in isolated tests of automation commands, including setup and Git hooks. Exercise the registered interface with controlled inputs, environment and fake executables. Assert status, streams and side effects. For example, simulate failed validation and check that a push sending content fails. Keep subprocesses away from the developer's checkout. When testing the full check, intercept `pnpm dev:test` to prevent recursion.

Import functions only from modules that remain inactive on import. For example, exercise CLI dispatch with an injected operation. Never import an entry point that starts a command on load.

Exclude live CLI, Git and npm operations, network, installation, delivery, integration and end-to-end suites, including opt-in variants.
