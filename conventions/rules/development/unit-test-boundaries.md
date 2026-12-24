---
trigger:
  - Read when discovering or running a package's unit tests.
  - Read when selecting test boundaries, injected adapters or fixtures for filesystem, Git, npm and archive behavior.
  - Read when considering subprocess, installation, network, integration or end-to-end coverage.
reviewedHash: '4085c0835a9f5aa74aaa24a1380799311cae1fc7bbbb133ecce5a74630d3375a'
---

# Unit test boundaries

Run each authored suite once from source with `pnpm test`. Limit discovery to the package's own tests. Use small inputs and injected adapters, such as supplying bytes to an archive parser.

Only isolated tooling command tests may run subprocesses. Exercise the registered interface with controlled inputs, environment and fake external tools. Assert status, streams and side effects. For example, simulate failed validation and check that a push sending content fails. Never import executable commands, recurse into the full check or touch the developer's checkout.

Exclude live CLI, Git and npm operations, network, installation, delivery, integration and end-to-end suites, including opt-in variants.
