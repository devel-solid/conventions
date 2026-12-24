---
trigger:
  - Read before preparing a new checkout or rerunning dependency setup.
  - Read when changing dependency installation, frozen-lockfile enforcement, or Git hook setup.
  - Read when deciding how checks should handle missing or stale dependencies.
reviewedHash: '5374e51eeee96ad90ae813051b79269b0518440da2ada711f19d19732a749ba9'
---

# Checkout preparation

Use Git, Node.js from `.nvmrc` and pnpm from `engines.pnpm` in the root manifest. After cloning, `pnpm --config.verify-deps-before-run=false run dev:setup` installs dependencies including development tools from the frozen lockfile, enables the native Git pre-push hook, and runs the shared check gate. Keep the setup entrypoint runnable without installed project dependencies.

Verify the executable project pre-push hook and its effective Git path. Preserve custom hook paths and existing hooks that activation would displace. Delivery preflight reports inactive hooks before preparation. Only explicit checkout setup or authorized local repair can change the configuration.

Keep dependency installation explicit. Limit the verification override to dependency-free startup. CI can verify pinned tools before installation. The native hook can classify pushes before checking dependencies. Both setup and the hook must restore normal verification before running `pnpm run dev:check`.

For example, deleting a remote branch needs no installed tests. A push that also updates a branch requires validation. If dependencies are stale, fail that push and rerun explicit setup. Installing during a push would change the checkout under review.
