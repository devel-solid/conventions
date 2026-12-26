---
trigger:
  - Read when discovering or running unit tests.
  - Read when selecting test boundaries, injected adapters or fixtures for filesystem, Git, npm and archive behavior.
  - Read when considering subprocess, installation, network, integration or end-to-end coverage.
reviewedHash: '4085c0835a9f5aa74aaa24a1380799311cae1fc7bbbb133ecce5a74630d3375a'
---

# Unit test boundaries

Run each authored suite once from source with `pnpm tools repository test`. Limit discovery to root `tests/**/*.test.mjs`. Use small inputs and injected adapters, such as supplying bytes to an archive parser.

Allow subprocesses only in isolated tests of automation commands, including setup and Git hooks. Exercise the registered interface with controlled inputs, environment and fake external tools. Assert status, streams and side effects. For example, simulate failed validation and check that a push sending content fails. Keep subprocesses away from the developer's checkout. When testing the full check, intercept the test runner to prevent recursion.

Import functions only from modules that remain inactive on import. For example, exercise CLI dispatch with an injected operation. Never import an entry point that starts a command on load.

Exclude live CLI, Git and npm operations, network, installation, delivery, integration and end-to-end suites, including opt-in variants.
