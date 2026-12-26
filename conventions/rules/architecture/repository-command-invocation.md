---
trigger:
  - Read when calling repository operations from the root, local skills, hooks, workflows or composite actions.
  - Read when deciding whether a command must run before dependencies are installed.
  - Read when passing arguments and options to `pnpm tools` or handling output and exit status.
reviewedHash: '7dfb2cb4f647687fbc38a89860e2a2e0a156e1f4728d2c1ec4d7b19de7bdb4b5'
---

# Repository command invocation

Call internal operations from the repository root with `pnpm tools <group> <operation> [arguments...]` or the explicit `pnpm run tools` form. Never launch an operation file as a standalone command. For example, the publication workflow uses `pnpm tools ci plan` after setup.

Keep the group and operation literal so repository checks can verify the pair against the same declarations that drive command help. For example, `prepare` exists under `ci` and `publish`. Checking the operation alone could also admit it under `repository`, where it does not exist.

The root installer and native pre-push hook must be able to start without installed dependencies. Keep prerequisite checks, installation and hook activation in `./install`. Classify updates in the hook before deciding whether to invoke `pnpm tools`. Run the command with normal dependency verification.

Consult `--help` at the root, group or operation level for accepted inputs. Supply each option once and preserve each positional value as a single argument. For example, `pnpm --silent tools repository inspect "out/my package.tgz"` passes one archive path. Omitting the quotes splits it into two arguments and triggers a usage error.

Use silent pnpm execution when parsing JSON. Preserve the working directory, environment, stdin, machine-readable stdout, diagnostics on stderr and operation exit status. For example, an operation that fails with status 7 must reach the caller as 7. Reserve status 2 for usage errors in the parser.

Check the installer, hook, workflows, composite actions and local publishing skill with `pnpm tools repository check`. Exclude unrelated third-party skills.
