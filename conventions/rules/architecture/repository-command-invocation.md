---
trigger:
  - Read when calling repository operations from the root, local skills, hooks, workflows or composite actions.
  - Read when deciding whether a command must run before dependencies are installed.
  - Read when forwarding command arguments, streams or exit status.
reviewedHash: '7dfb2cb4f647687fbc38a89860e2a2e0a156e1f4728d2c1ec4d7b19de7bdb4b5'
---

# Repository command invocation

Keep root scripts for workspace operations. Avoid aliases that simply forward to one executable or package task. Root scripts can call installed binaries directly, as in `tooling repository check`. Use `pnpm exec` for standalone calls. For example, CI runs `pnpm exec tooling ci plan` from the workspace root after installing dependencies. Consumers must never depend on a command's implementation path.

Check both forms against executables exposed by declared dependencies. Keep the tooling group and operation literal so checks can verify the pair before execution. For example, `prepare` exists in both `ci` and `publish`. Checking the operation alone could also admit it under `repository`, where it does not exist.

Reserve filtered tooling scripts for checkout setup, tool verification and push classification. Map `dev:setup`, `dev:verify-tools` and `git:pre-push` to checkout commands that work before installation. Select the exact package with `--filter @devel-solid/conventions-tooling --fail-if-no-match`. Use the invocation directory for checkout operations and pnpm's workspace-root option for root tasks.

Forward the arguments after the group and operation unchanged. Preserve the working directory, environment, stdin, machine-readable stdout, diagnostics on stderr and operation exit status. Use silent execution when parsing JSON. Filtered pnpm commands report success or failure. Use the installed executable when a caller needs a specific exit code.

Keep repository-only skills, hooks and workflows focused on instructions, provisioning, permissions and forwarding inputs and outputs. Check the local publisher's commands and exclude unrelated third-party skills. Verify the command interfaces with `pnpm check`.
