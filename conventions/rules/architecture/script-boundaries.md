---
trigger:
  - Read when choosing between a package maintenance task and a command offered to callers.
  - Read when exposing, naming or verifying tooling subcommands.
  - Read when checking which packages provide a recursive task.
  - Read when initializing a command or resolving paths relative to the invoking checkout.
  - Read when calling repository operations from the root, local skills, hooks, workflows or composite actions.
  - Read when deciding whether a command must run before dependencies are installed.
reviewedHash: '03230375f4e8290be1f14319f96b78cb1888a47eabb278927dff2da406647399'
---

# Script boundaries

Let each package define its own tasks and map each executable to its implementation. Use pnpm for recursive execution, filters and task dependencies. Require at least one selected workspace member to provide each recursive task. A root wrapper alone cannot provide it. The root coordinates repository commands and consumes tooling as a workspace development dependency.

Keep maintenance tasks in the package that owns the resources. For example, the CLI owns `build.mjs`, `check.mjs` and `inspect.mjs`. Skills and default conventions each own a `check.mjs`. Moving those checks into tooling would couple it to private resource layouts. A task that runs `node --check` directly, as in tooling and utils, needs no script file.

Expose product commands such as `install` and `doctor` through `conventions`. Give the private tooling package one installed executable. Use `tooling <group> <operation> [arguments...]` with lowercase names and hyphens within compound names. Put the verb before its object, as in `tooling publish check-merge`. Migrate callers together when renaming a command and retire the old name.

Define the available pairs once inside tooling. Use that definition for dispatch, general and group help and repository checks. Load only the selected operation and call it explicitly. Importing a module must leave its operation inactive. For example, `tooling ci --help` must list operations without reading a workflow event or looking for credentials.

Keep root scripts for workspace operations. Avoid aliases that simply forward to one executable or package task. Root scripts can call installed binaries directly, as in `tooling repository check`. Use `pnpm exec` for standalone calls. For example, CI runs `pnpm exec tooling ci plan` from the workspace root after installing dependencies. Consumers must never depend on a command's implementation path.

Check both forms against executables exposed by declared dependencies. Keep the tooling group and operation literal so checks can verify the pair before execution. For example, `prepare` exists in both `ci` and `publish`. Checking the operation alone could also admit it under `repository`, where it does not exist.

Reserve filtered tooling scripts for checkout setup, tool verification and push classification. Map `dev:setup`, `dev:verify-tools` and `git:pre-push` to checkout commands that work before installation. Select the exact package with `--filter @devel-solid/conventions-tooling --fail-if-no-match`. Use the invocation directory for checkout operations and pnpm's workspace-root option for root tasks.

Initialize each command explicitly in its entry point. For example, filtered scripts start in the tooling package. Call `initializeCheckout` before reading checkout-relative files. Changing directories on import would also move callers that only need to inspect the module.

Forward the arguments after the group and operation unchanged. Preserve the working directory, environment, stdin, machine-readable stdout, diagnostics on stderr and operation exit status. Use silent execution when parsing JSON. Filtered pnpm commands report success or failure. Use the installed executable when a caller needs a specific exit code.

Keep repository-only skills, hooks and workflows focused on instructions, provisioning, permissions and forwarding inputs and outputs. Check the local publisher's commands and exclude unrelated third-party skills. Verify the command interfaces with `pnpm check`.
