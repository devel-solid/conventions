---
trigger:
  - Read when choosing where to put product code, resource templates or repository automation.
  - Read when changing the root package, its entry points or the implementation language.
reviewedHash: '7219ae43d201d38df449ee0ee79761b789dce676c9f8f7680c6e6add6d0a55ae'
---

# Repository layout

Keep one public package, `@devel-solid/conventions`, with one root manifest, version, README and lockfile. Write JavaScript ESM runnable from source on the supported Node.js lines. Markdown examples may use other languages.

Keep the product under `src/`. Use `src/cli.mjs` for the source executable, `src/commands/` for product commands and `src/utils/` for product utilities. Keep the templates for clients in `src/default-conventions/rules/` and `src/skills/`. For example, editing a rule under `conventions/rules/` changes this project's agreement. To change what a new project receives, edit the default template.

Put checkout programs in `scripts/<group>/<command>.mjs` and reusable functions in `scripts/utils/`. Mirror these paths under `tests/scripts/`. Keep fixtures and test support under `tests/`. Create directories only for roles the project needs.
