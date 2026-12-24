---
trigger:
  - Read when assigning behavior to the CLI, skills, default conventions or shared utilities.
  - Read when designing package exports or reviewing cross-package imports and production consumers.
  - Read when choosing between private command or script logic, a package-local utility and a shared package export.
---

# Product boundaries

Consume another package through its declared public interface. Keep file discovery, assembly and internal filenames with the owner. Expose selected operations through explicit exports. Never use a relative path, a wildcard export or a manifest lookup to reach another package's implementation or tests.

The CLI parses arguments and dispatches directly to install or doctor. Both commands share health assessment and installation planning inside the CLI. Keep command selection out of the shared library. Keep help and version independent of resource loading. Keep standalone validation and synchronization in the Build skill. Each skill owns its own operation and must work without the CLI or a sibling skill. Product code must stay independent of repository automation and tests. Keep operations callable with injected adapters.

Skills supplies complete installable trees. Default conventions supplies each rule's identity, destination and original bytes. For example, adding a default changes its owner. A parallel filename list in the CLI or in release tooling would make the consumer responsible for discovering that addition.

Keep single-consumer details, including script logic, with their owner. Share behavior between independent callers inside a package through named imports from its local utilities. For example, the skills entry point imports `prepareSkills` from `./utils/assemble.mjs`. The CLI only needs the public `buildSkills` operation from `@devel-solid/conventions-skills`.

Use `@devel-solid/conventions-utils` for behavior shared by independent production consumers across packages, such as Build and doctor planning the same index changes. Count actual callers behind aliases and re-exports. Tests, generated copies and repeated uses by one caller do not justify sharing. A public entry point can serve a single consumer. For example, the CLI alone consumes the complete skill trees. The skills package owns that public operation even though only one package calls it.
