---
trigger:
  - Read when choosing where to put product code, resource templates or repository automation.
  - Read when changing the root package, its entry points or the implementation language.
reviewedHash: 'c42d793d0cb1f085e22924c9205d189b47973ca0a10ecf4166e87bb613e564bd'
---

# Repository layout

Keep one public package, `@devel-solid/conventions`, with one root manifest, version, README and lockfile. Write JavaScript ESM runnable from source on the supported Node.js lines. Markdown examples may use other languages.

Keep the product under `src/`. Use `src/cli.mjs` for the source executable, `src/commands/` for product commands and `src/utils/` for product utilities. Keep the templates for clients in `src/default-conventions/rules/` and `src/skills/`. For example, editing a rule under `conventions/rules/` changes this project's agreement. To change what a new project receives, edit the default template.

Put internal automation under `tooling/`. Use `tooling/index.mjs` for dispatch, `tooling/<group>/<operation>.mjs` for operations and `tooling/utils/` for internal utilities. Keep fixtures and test support under `tests/`. Create directories only for roles the project needs.
