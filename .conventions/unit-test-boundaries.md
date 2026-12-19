---
trigger:
  - Read when adding or modifying versioned automated tests or choosing their location.
  - Read when selecting test boundaries, injected adapters, or fixtures for filesystem, Git, npm, and archive behavior.
  - Read when considering subprocess, installation, network, integration, or end-to-end coverage.
---

# Unit test boundaries

- Version only lightweight unit tests under each applicable `tests/unit/`. Exercise parsers, renderers, planners, and injected filesystem/Git/npm boundaries with small inputs. Do not add subprocess, CLI/Git/npm, network, installation, disposable-project, integration, or end-to-end test suites, including opt-in variants.

Use injected adapters for lightweight unit tests rather than invoking the live dependency.

For example, an in-memory installation planner can start with two recognized skill trees and assert that install restores the third while preserving authored bytes. Spawning npm to install a disposable project would test a different boundary and is not a versioned unit test. Archive fixtures may be small byte buffers supplied to the archive parser.
