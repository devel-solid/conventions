---
trigger:
  - Read when calling checkout scripts from programs, tests, local skills, hooks, workflows or composite actions.
  - Read when deciding whether a command must run before dependencies are installed.
  - Read when forwarding arguments, environment, streams or exit status between processes.
reviewedHash: '7dfb2cb4f647687fbc38a89860e2a2e0a156e1f4728d2c1ec4d7b19de7bdb4b5'
---

# Repository command invocation

Run a checkout command from the root through pnpm in its own process. Supply a literal registered name, as in `pnpm ci:plan` or `pnpm run ci:plan`. Only the manifest may launch a registered program by path. The installer, native Git hook and bundled product executable have their own entry points. Never import or re-export a program, including in tests. For example, `dev:dogfood` runs `pnpm dev:build` and starts the bundled installer only after success. Share calculations through named utility imports.

Preserve the checkout, environment, normal dependency verification, argument boundaries and required streams. Use silent execution when reading JSON. For example, `pnpm --silent dev:inspect "out/my package.tgz"` passes a single path. Keep progress and diagnostics off machine-readable stdout. Stop dependent steps on failure and propagate the numeric exit status.

Keep prerequisite checks, installation and hook activation in `./install`. The installer and native pre-push hook must start without installed dependencies. Classify push updates before invoking `pnpm dev:check`. Verify command references in programs, tests, bootstrap files, workflows, composite actions and the local publishing skill against the root manifest. Exclude unrelated third-party skills.
