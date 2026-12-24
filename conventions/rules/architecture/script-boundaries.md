---
trigger:
  - Read when registering, renaming or running project commands or changing the runner.
  - Read when deciding where script logic belongs and which functions may be shared.
  - Read when registering a local skill or calling repository operations from skills, hooks or workflows.
reviewedHash: '03230375f4e8290be1f14319f96b78cb1888a47eabb278927dff2da406647399'
---

# Script boundaries

Group operations by namespace in the root `package.json`. Register each once as `namespace:operation` with value `node scripts/run.mjs`. Both parts use lowercase kebab case starting with a letter. Only `prepack` forwards directly to `pnpm run dev:build`.

Only the dependency-free runner loads commands. Resolve the registered `npm_lifecycle_event`, rejecting malformed names and missing, linked, escaping or non-regular targets. Await execution on import. Preserve arguments, environment, streams and exit status.

Register `report:preview` for `scripts/commands/report/preview.mjs` and saving as a separate operation. A positional menu hides choices from the catalog. Even another command calls `pnpm run report:preview`. Keep JSON on stdout and diagnostics on stderr. Use silent mode when stderr must also be machine-readable.

Register repository-only skills authored here in `localSkills()` in `scripts/helpers/catalog.mjs`. Exclude third-party skills from this catalog and its checks. Like the publisher, local skills call package scripts such as `pnpm run dev:check`. Direct calls to private commands bypass the runner. Limit local skills, hooks, workflows and composite actions to instructions, tool provisioning, permissions and forwarding inputs and results.

Commands export nothing. Keep single-use logic private. Share helpers across namespaces through literal named imports from `scripts/helpers/`. Export only named functions imported by at least two distinct production files. Exclude tests, self-use, re-exports and repeated imports. A parser called twice by one command stays there. Inline it again if its second caller disappears. Remove redundant code and wrappers while preserving behavior and safeguards.

Commands and helpers may import canonical APIs from `src/`. Keep dependencies one-way. Never import commands, the runner or tests. The packaged CLI and offline product skills retain their own entrypoints.

Run `pnpm run dev:check` to verify the catalog, imports, exports, callers and test suite. Review scope, duplication and shell behavior separately.
