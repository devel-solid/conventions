---
trigger:
  - Read when choosing between a package maintenance task and a command offered to callers.
  - Read when naming a tooling binary or checking which packages provide a recursive task.
  - Read when initializing a command or resolving paths relative to the invoking checkout.
  - Read when calling repository operations from the root, local skills, hooks, workflows or composite actions.
  - Read when deciding whether a command must run before dependencies are installed.
reviewedHash: '03230375f4e8290be1f14319f96b78cb1888a47eabb278927dff2da406647399'
---

# Script boundaries

Let each package define its own tasks and map each executable to its implementation. Use pnpm for recursive execution, filters and task dependencies. Require at least one selected workspace member to provide each recursive task. A root wrapper alone cannot provide it. The root coordinates repository commands and consumes tooling as a workspace development dependency.

Keep maintenance tasks in the package that owns the resources. For example, the CLI owns `build.mjs`, `check.mjs` and `inspect.mjs`. Skills and default conventions each own a `check.mjs`. Moving those checks into tooling would couple it to private resource layouts. A task that runs `node --check` directly, as in tooling and utils, needs no script file.

Expose product commands such as `install` and `doctor` through the CLI. Expose installed repository operations through the tooling package's `bin`. Name each binary `tooling-<group>-<operation>` in lowercase with hyphens. Put the verb before its object in compound operations, as in `tooling-publish-check-merge` and `tooling-publish-check-version`. Keep the public CLI name `conventions` separate from repository tooling.

Keep executable entry points separate from importable operations. For example, `tooling-repository-check` maps to `src/commands/repository/check.mjs`. It imports `checkModules` from `../../utils/modules.mjs`.

Keep root scripts for workspace operations. Avoid aliases that simply forward to one executable or package task. Root scripts can call installed binaries directly, as in `tooling-repository-check`. Use `pnpm exec` for standalone calls. Check both forms against the binaries exposed by declared dependencies. Consumers must never depend on a command's implementation path.

Expose every CI command as a tooling binary. For example, run `pnpm exec tooling-ci-plan` from the workspace root after installing dependencies.

Reserve filtered tooling scripts for checkout setup, tool verification and push classification. Map `dev:setup`, `dev:verify-tools` and `git:pre-push` to checkout commands that work before installation. Select the exact package with `--filter @devel-solid/conventions-tooling --fail-if-no-match`. Use the invocation directory for checkout operations and pnpm's workspace-root option for root tasks.

Initialize each command explicitly in its entry point. For example, filtered scripts start in the tooling package. Call `initializeCheckout` before reading checkout-relative files. Changing directories on import would also move callers that only need to inspect the module.

Preserve arguments, environment, stdin, machine-readable stdout and diagnostics on stderr. Use silent execution when parsing JSON. Filtered pnpm commands report success or failure. Use the installed executable when a caller needs a specific exit code.

Keep repository-only skills, hooks and workflows focused on instructions, provisioning, permissions and forwarding inputs and outputs. Check the local publisher's commands and exclude unrelated third-party skills. Verify the command interfaces with `pnpm check`.
