---
trigger:
  - Read when exposing, naming or verifying tooling subcommands.
  - Read when initializing a command or resolving paths relative to the invoking checkout.
reviewedHash: 'ceb919e97923eee36f0149305c3eb7016429b5c686430156a7284ecc587bea82'
---

# Tooling commands

Expose product commands such as `install` and `doctor` through `conventions`. Give the private tooling package one installed executable. Use `tooling <group> <operation> [arguments...]` with lowercase names and hyphens within compound names. Put the verb before its object, as in `tooling publish check-merge`. Migrate callers together when renaming a command and retire the old name.

Define the available pairs once inside tooling. Use that definition for dispatch, general and group help and repository checks. Load only the selected operation and call it explicitly. Importing a module must leave its operation inactive. For example, `tooling ci --help` must list operations without reading a workflow event or looking for credentials.

Initialize each command explicitly in its entry point. For example, filtered scripts start in the tooling package. Call `initializeCheckout` before reading checkout-relative files. Changing directories on import would also move callers that only need to inspect the module.
