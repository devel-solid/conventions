---
trigger:
  - Read when calling checkout scripts from programs, tests, local skills, hooks, workflows or composite actions.
  - Read when deciding whether a command must run before dependencies are installed.
  - Read when deciding which prerequisites a command must verify at execution time.
  - Read when forwarding arguments, environment, streams or exit status between processes.
reviewedHash: 'ba2fd4a540cf0e0bdc9d3a750fb58b77578f5573b0bbcc3a00d409353845fb2d'
---

# Repository command invocation

Run a checkout command from the root through pnpm in its own process. Supply a literal registered name, as in `pnpm ci:plan` or `pnpm run ci:plan`. Only the manifest may launch a registered program by path. The installer, native Git hook and bundled product executable have their own entry points. Never import or re-export a program, including in tests. For example, `dev:dogfood` runs `pnpm dev:build` and starts the bundled installer only after success. Share calculations through named utility imports.

Preserve the checkout, environment, normal dependency verification, argument boundaries and required streams. Use silent execution when reading JSON. For example, `pnpm --silent dev:inspect "out/my package.tgz"` passes a single path. Keep progress and diagnostics off machine-readable stdout. Stop dependent steps on failure and propagate the numeric exit status.

Keep setup prerequisite checks, dependency installation and hook activation in `./install`. Commands verify the runtime requirements they depend on without changing the environment. For example, `pnpm dev:check` must reject a Node.js version different from `.nvmrc` even after a successful installation. A later shell can select a different runtime.

The installer and native pre-push hook must start without installed dependencies. Classify push updates before invoking `pnpm dev:check`. Verify command references in programs, tests, bootstrap files, workflows, composite actions and the local publishing skill against the root manifest. Exclude unrelated third-party skills.
