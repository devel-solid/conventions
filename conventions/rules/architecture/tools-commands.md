---
trigger:
  - Read when exposing, naming or verifying `pnpm tools` subcommands.
  - Read when declaring `pnpm tools` arguments, options, help or usage errors.
  - Read when initializing a command or resolving paths relative to the invoking checkout.
reviewedHash: 'ceb919e97923eee36f0149305c3eb7016429b5c686430156a7284ecc587bea82'
---

# Tools commands

Keep `install` and `doctor` on the product CLI. Expose internal operations through the single root script `"tools": "node tools/index.mjs"`. Register each operation under `repository`, `ci` or `publish`. Use lowercase names with hyphens and put the verb before its object, as in `check-merge`. Migrate callers together and retire the old spelling when renaming a command.

Build a fresh Commander tree for each caller so parsed options cannot leak between calls. Declare each command's description, arguments, options and literal lazy loader once. Derive dispatch, help and repository invocation checks from the tree. Never construct an import path from user input.

Handle help and syntax errors before importing any operation. Root, group and operation help go to stdout with status 0. For example, `pnpm tools ci upload --help` must work without reading a workflow event or looking for credentials. Reject missing or unknown selectors, missing or surplus values, unknown or repeated options and invalid combinations with a diagnostic and relevant usage on stderr, empty stdout and status 2. Suggest close spellings without running them.

Have the facade load only the selected operation and await its named `run` function. Pass positional values in declaration order followed by a plain options object when options are declared. Keep Commander objects and command-line parsing in the facade. Operations may call each other directly. For example, the repository check passes `{ check: true }` to the formatter to avoid writing files.

Keep domain checks and operational failures with their owner. The parser rejects `--head` without a target version. The operation verifies that the supplied revision still matches HEAD. Resolve checkout paths from the invoking root. Importing a module must leave its operation inactive and the working directory unchanged.
