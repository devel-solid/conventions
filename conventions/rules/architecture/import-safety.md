---
trigger:
  - Read when checking import safety in utilities, repository operations and reusable fixtures.
  - Read when moving initialization between an entry point and an imported module.
  - Read when testing import behavior.
reviewedHash: '245f6b664aeadf2e245c6db0b81b893d856da4d85342b26f8b820416e7ffd0ac'
---

# Import safety

Make utilities, repository operations and reusable fixtures safe to import before setup, including through their dependencies. Keep application I/O, process changes, tool discovery, network calls, handler registration and output inside explicitly invoked operations. Leave startup to the entry point. For example, load a workflow event when the selected CI operation runs. A top-level read or class static initializer could make help fail outside CI.
