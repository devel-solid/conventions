---
trigger:
  - Read when checking import safety in utilities, declared library entry points and reusable fixtures.
  - Read when moving initialization between an entry point and an imported module.
  - Read when testing import behavior.
reviewedHash: '245f6b664aeadf2e245c6db0b81b893d856da4d85342b26f8b820416e7ffd0ac'
---

# Import safety

Make utilities, declared library entry points and reusable fixtures safe to import before setup, including through their dependencies. Keep application I/O, process changes, tool discovery, network calls, handler registration and output inside explicitly invoked operations. Leave startup to the entry point. For example, a command can call `initializeCheckout` to change directories. A side-effect import or a class static initializer that changes directories would move every importer before it could choose a checkout.
