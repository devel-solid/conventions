# Shared convention operations

Import named operations from `@devel-solid/conventions-utils`. Use `validate({ repoRoot }, { io })` for input-only checks or
`sync({ repoRoot, check: true }, { io })` to check index freshness.
Both return `{ exitCode, result }`. Pass `dryRun: true` to preview synchronization.
Omitting both flags applies the plan.

Use `prepareProject(repoRoot, io)` for project preflight, `validateInputs(root, io)`
to obtain parsed rules and `planIndex(io, root, inputs)` to assess ownership and
plan effects without writing. Each call to `createDisk()` provides a fresh adapter.
The CLI owns installation and diagnosis. Each skill bundles its own operations.

Tests can import `memory`, `validationModes`, `INDEX_HEADER`, `parseMarkdown` and
`validateConvention` from `@devel-solid/conventions-utils/testing`. Create fresh
fixtures per test. Production code must keep the testing subpath out of bundles.

Run `pnpm --filter conventions-utils test` for this package or
`pnpm --filter ...conventions-utils test` to include its dependents.
