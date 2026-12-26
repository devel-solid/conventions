---
trigger:
  - Read when assigning behavior to the CLI, skills, default conventions or shared utilities.
  - Read when reviewing dependencies between product modules, tests and repository automation.
  - Read when deciding whether logic belongs to a single caller or a shared utility.
reviewedHash: '53c68ac71fc4a18b5378a9f188ac22cc0ff9ea9a43ff013af47345c233208744'
---

# Product boundaries

The CLI parses arguments and dispatches directly to install or doctor. Both commands share health assessment and installation planning. Keep help and version independent of resource loading. Each skill owns its operation, including validation and final index synchronization, and must work without the CLI or a sibling skill.

Allow repository automation to call product code for assembly and inspection. Keep product code independent of automation, tests and fixtures. Keep product operations callable with injected adapters. Checkout programs may share named functions, while calls between programs go through pnpm.

Keep discovery, assembly and internal filenames with the resource owner. Skill assembly supplies complete installable trees. Default discovery supplies each rule's identity, destination and original bytes. A parallel list of filenames in the CLI or release scripts would need a separate update every time a default changes.

Use named local imports to share behavior between independent production callers. For example, the editing skills and doctor share index planning. Count actual callers behind aliases and re-exports. Tests, generated copies and repeated uses by one caller do not justify sharing. Keep single-consumer details with their owner.
