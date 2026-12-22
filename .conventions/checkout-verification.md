---
trigger:
  - Read when changing behavior or choosing focused unit checks during implementation.
  - Read before reporting local changes ready for delivery.
  - Read when changing the shared check gate, pre-push checks, or CI validation.
  - Read when rebuilding canonical resources, refreshing installed skills, or checking convention and index freshness.
---

# Checkout verification

- Run focused tests while changing behavior and root `pnpm run dev:check` before reporting readiness. Keep pre-push and CI on the same gate, including read-only checks of authored conventions, the generated index, and installed resource drift. Do not format generated resources independently of their canonical installation. Treat builds, real local application, and package/archive inspection as separate delivery operations; report their actual evidence without claiming installed-package or live-provider coverage.

- Run the full check after dogfooding and before committing a release. Pre-push runs it again whenever any update sends content. Empty pushes and deletion-only pushes send no content. Always require independent PR validation.

- The versioned conventions and installed skills must work before rebuilding. `pnpm run dev:dogfood` builds canonical package sources, installs the three skills as one versioned set with the compiled checkout CLI, and synchronizes the index using the canonical build skill support. `pnpm run dev:check-resources` reuses that support for read-only index validation and freshness; no duplicate generator, global CLI, or published package is required.

Before: format generated SKILL.md copies until checks pass while their sources still differ. After: format canonical sources, rebuild and refresh through dogfooding, then run the shared check gate. A successful unit suite establishes the tested boundaries; inspect the actual package archive separately before claiming delivery inventory coverage.
