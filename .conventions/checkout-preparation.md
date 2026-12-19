---
trigger:
  - Read before preparing a new checkout or rerunning dependency setup.
  - Read when changing dependency installation, frozen-lockfile enforcement, or Git hook setup.
  - Read when deciding how checks should handle missing or stale dependencies.
---

# Checkout preparation

Use the pnpm version pinned in package metadata. After cloning, `node scripts/setup.mjs` installs dependencies including development tools from the frozen lockfile, enables the native Git pre-push hook, and runs the shared check gate. Keep the setup entrypoint runnable without installed project dependencies.

Keep dependency installation explicit: checks and hooks fail on a stale installation rather than installing implicitly.

For example, on a new checkout with the pinned pnpm available, run the Node setup entrypoint to complete preparation. Invoking setup through `pnpm run` can fail before the script starts because dependency verification rejects the missing installation. If dependencies later become stale, rerun the explicit setup command; checks and hooks still report that condition instead of silently installing.
