---
trigger:
  - Read when naming, registering or validating checkout scripts in package.json.
  - Read when handling command arguments, usage errors or checkout paths.
reviewedHash: '14c21d9826d7fae98425035d840163bb1f1e85bbb3485828b2d3d0f33e3ef40b'
---

# Checkout commands

Keep `install` and `doctor` on the public CLI. Register checkout commands only in the root `package.json`. Use exactly two lowercase kebab-case segments separated by a colon. Choose `dev`, `ci` or `release` as the group and use a concise action or query name, as in `release:check-merge` or `release:versions`. Update all callers with any name change.

Each value launches one executable. Use Node's test runner for `dev:test` and Prettier for `dev:format` and `dev:check-format`. Those executables handle their own arguments. Map each other command to `node scripts/<group>/<command>.mjs`. Keep sequencing and branching in the owning program. Discover commands with `pnpm run`.

Each JavaScript program validates its inputs before starting work and resolves paths from the invoking checkout. Reject missing or surplus values, unknown or repeated options and invalid combinations with a diagnostic on stderr, empty stdout and status 2. For example, `release:versions` requires a target version when given `--head`. After parsing, the release check determines whether that revision still matches HEAD.
