---
trigger:
  - Read before preparing a fresh checkout or reinstalling development dependencies.
  - Read when changing the frozen install, pinned tool checks or native Git hook setup.
  - Read when deciding which operations can run with absent or stale dependencies.
reviewedHash: '2ab52d3aa799de4dc121a430e120d831e27ed2a8c7aee43be9798a3394548584'
---

# Checkout preparation

Run `./install` from the repository root to prepare a local checkout. This executable Node.js file must work before dependency installation. Check Git, the exact Node.js version from `.nvmrc` and the exact pnpm version from the root `engines.pnpm` before changing dependencies or hooks. Reject even a Node.js patch mismatch within the supported client range.

Check for hook conflicts before installing. Preserve custom hook paths and existing hooks that activation would displace. Install development dependencies with `pnpm ci --prod=false`, enable the native pre-push hook, verify its executable bit and effective Git path, then run `pnpm dev:check`. Stop on failure and report completed effects and pending work. Delivery preflight reports inactive hooks. Only explicit setup or authorized local repair can change the configuration.

Each CI job uses the shared setup action to provision pinned Node.js and pnpm and run `./install --ci`. This mode checks the prerequisites and runs `pnpm ci --prod=false --ignore-scripts`. Leave hook configuration untouched and let the job choose the subsequent checks.

Keep dependency installation explicit. The hook validates every update from stdin and rejects malformed input. Empty input or valid deletions alone need no installed dependencies beyond Node.js and Git. For example, a push that deletes one branch and updates another requires the full check once. Stale dependencies block it until explicit setup restores them. Never install dependencies during a push.
