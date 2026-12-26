---
trigger:
  - Read when checking import safety in utilities, checkout programs and reusable fixtures.
  - Read when moving initialization between an entry point and an imported module.
  - Read when testing import behavior.
reviewedHash: 'a65fcbab939787dfea3e738c7fc2ae2964546532a85a70236b4720971ab42e58'
---

# Import safety

Make utilities and reusable fixtures safe to import before setup, including through their dependencies. Keep application I/O, process changes, executable discovery, network calls, handler registration and output inside explicitly invoked functions. Checkout programs own startup and export nothing. For example, `ci:upload` loads a workflow event after validating its arguments. Reading the event in a shared module initializer would break other callers outside CI.
