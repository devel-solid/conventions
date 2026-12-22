---
trigger:
  - Read when registering, renaming or running project commands or changing the runner.
  - Read when deciding where script logic belongs and which functions may be shared.
  - Read when a local skill, hook or workflow needs a repository operation.
---

# Script boundaries

Register each operation once in the root `package.json`. Group entries by namespace. Both parts of `namespace:operation` use lowercase kebab case starting with a letter. Each value is `node scripts/run.mjs`. Only the native `prepack` hook differs, forwarding to `pnpm run dev:build`.

The dependency-free runner selects the registered `npm_lifecycle_event`. Reject malformed names and missing, linked, escaping or non-regular targets. Only the runner loads commands. Await execution on import and preserve arguments, environment, streams and exit status.

For example, register `report:preview` for `scripts/commands/report/preview.mjs` and give saving its own operation. A positional menu hides choices from the catalog. Call `pnpm run report:preview` even from another operation. Keep JSON on stdout and diagnostics on stderr. Use silent mode when stderr must also be machine-readable. Keep local skills, hooks, workflows and composite actions limited to instructions, tool provisioning, permissions and forwarding inputs and results.

Commands export nothing. Keep single-use logic private. Use literal named imports from `scripts/helpers/` across namespaces. Export only named functions imported by at least two distinct production files. Tests, self-use, re-exports and repeated imports do not count. A parser used twice by one operation stays there. Inline it again if its second caller disappears. Remove obsolete wrappers and redundant code while retaining behavior and safeguards.

Commands and helpers can consume canonical product APIs in `src/`. Keep dependencies one-way. Never import commands, the runner or tests. The packaged CLI and offline product skills keep their own entrypoints.

Run `pnpm run dev:check` to verify the catalog, imports, exports, callers and test suite. Review operation scope, duplication and shell behavior separately.
