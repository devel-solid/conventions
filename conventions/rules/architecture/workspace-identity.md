---
trigger:
  - Read when defining a workspace package or choosing its implementation language.
  - Read when choosing entry points or directories for libraries, utilities, maintenance scripts and commands.
  - Read when exposing test support through a package subpath or importing it from another package.
reviewedHash: 'c42d793d0cb1f085e22924c9205d189b47973ca0a10ecf4166e87bb613e564bd'
---

# Workspace identity

Use a private pnpm workspace root and a single lockfile. Give each package under `packages/*` its own manifest, version, README and sibling `src/` and `tests/` directories. Keep JavaScript ESM runnable from source on the supported Node.js lines. Markdown examples may use other languages.

Declare `@devel-solid/conventions` as a `workspace:*` development dependency of the private root. Map `conventions` to `src/cli.mjs` in the CLI package and override the published binary with `dist/cli.js` during packing. For example, `pnpm exec conventions doctor` from the root must see unpublished edits even when an older build exists. Clients receive the self-contained build.

Map the private `tooling` executable to `./src/cli.mjs` in `packages/tooling/package.json`. It runs from source and needs no library index. Declare explicit library exports in the manifest, with `src/index.mjs` as the main entry for skills, default conventions and utils.

Create source directories only for roles the package has. Place maintenance executables in `src/scripts/`, commands in `src/commands/` and package-local utilities in `src/utils/`. Tooling groups commands by operation area in `src/commands/<group>/<operation>.mjs`. The shared utility library keeps its modules directly under `packages/utils/src/` to avoid repeating the package's role.

Reserve `@devel-solid/conventions-utils/testing` for tests. For example, a test in another package can import `validateConvention` from that subpath without exposing it through the production entry.
