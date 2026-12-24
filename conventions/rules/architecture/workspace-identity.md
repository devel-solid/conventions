---
trigger:
  - Read when defining a workspace package, its public identity or its dependencies.
  - Read when choosing entry points or directories for libraries, utilities, maintenance scripts and commands.
  - Read when exposing test support through a package subpath or importing it from another package.
  - Read when choosing the implementation language, Node.js lines, pnpm version or dependency pins.
  - Read when deciding which package and resources clients install.
reviewedHash: '3ee15c7a2ab6121af42d8464262fa324a656130a37737358db252b81e8828ecf'
---

# Workspace identity

Use a private pnpm workspace root and a single lockfile. Give each package under `packages/*` its own manifest, version, README and sibling `src/` and `tests/` directories. Keep JavaScript ESM runnable from source on the supported Node.js lines. Markdown examples may use other languages.

Choose entry points by role. Build the CLI from `src/cli.mjs` to `dist/cli.js`. Declare explicit library exports in the manifest, with `src/index.mjs` as the main entry for skills, default conventions and utils. Tooling exposes commands directly and needs no index.

Create source directories only for roles the package has. Place maintenance executables in `src/scripts/`, commands in `src/commands/` and package-local utilities in `src/utils/`. Tooling groups commands by operation area in `src/commands/<group>/<operation>.mjs`. The shared utility library keeps its modules directly under `packages/utils/src/` to avoid repeating the package's role.

Reserve `@devel-solid/conventions-utils/testing` for tests. For example, a test in another package can import `validateConvention` from that subpath without exposing it through the production entry.

Declare each dependency in the package that uses it. Resolve internal packages through `workspace:*`, reject cycles and use the strict root catalog for exact external versions. Pin checkout Node.js in `.nvmrc` and pnpm only in the private root's `engines.pnpm`. Keep the supported client range in the CLI's `engines.node`. Keep tool pins and platform support stable unless the change requires an update.

Publish only `@devel-solid/conventions` with the `conventions` binary. Keep skills, default conventions, utils and tooling private. Bundle product dependencies during assembly. Exclude checkout sources, installed copies, tests and repository tooling from the archive.

For example, a private library used during CLI assembly belongs in the CLI's development dependencies. Listing it as a runtime dependency would require clients to retrieve an unpublished package.
