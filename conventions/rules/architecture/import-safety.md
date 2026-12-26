---
trigger:
  - Read when checking import safety in utilities, checkout programs and reusable fixtures.
  - Read when moving initialization between an entry point and an imported module.
  - Read when testing import behavior.
reviewedHash: '245f6b664aeadf2e245c6db0b81b893d856da4d85342b26f8b820416e7ffd0ac'
---

# Import safety

Make utilities and reusable fixtures safe to import before setup, including through their dependencies. Keep application I/O, process changes, executable discovery, network calls, handler registration and output inside explicitly invoked functions. Checkout programs own startup and export nothing. For example, `ci:upload` loads a workflow event after validating its arguments. Reading the event in a shared module initializer would break other callers outside CI.
