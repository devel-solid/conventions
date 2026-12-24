---
trigger:
  - Read when checking import safety in utilities, declared library entry points and reusable fixtures.
  - Read when moving initialization between an entry point and an imported module.
  - Read when choosing utility exports, following re-exports or checking for state shared between callers.
---

# Utility modules

Make utilities, declared library entry points and reusable fixtures safe to import before setup, including through their dependencies. Keep application I/O, process changes, tool discovery, network calls, handler registration and output inside explicitly invoked operations. Leave startup to the entry point. For example, a command can call `initializeCheckout` to change directories. A side-effect import or a class static initializer that changes directories would move every importer before it could choose a checkout.

Use named imports for utilities. Export named functions, factories, classes and primitive constants. Apply the same rule to aliases and re-exports. Keep instances private, even when frozen or bound with `const`. Freezing a string leaves a primitive. An array returned by `map` remains an instance. For example, expose `isTestPath(path)` and keep the regular expression behind the predicate. Callers need the classification alone.

Give each caller its own mutable data. A factory for a resource tree must create fresh nested lists and buffers. Returning a cached tree through a getter or copying only its outer object lets one caller's edits change the next caller's input.
