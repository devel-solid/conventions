---
trigger:
  - Read when changing behavior or choosing focused unit checks during implementation.
  - Read before reporting local changes ready for delivery.
  - Read when changing the shared check gate, pre-push checks, or CI validation.
  - Read when rebuilding canonical resources, refreshing installed skills, or checking convention and index freshness.
---

# Checkout verification

- Run focused units while changing behavior and root `pnpm run check` before reporting readiness. Keep pre-push and CI on the same gate, including read-only checks of authored conventions, the generated index, and installed resource drift. Do not format generated resources independently of their canonical installation. Treat builds, real local application, and package/archive inspection as separate delivery operations; report their actual evidence without claiming installed-package or live-provider coverage.

- During delivery run the full local check once after dogfooding, before committing. Focused units belong to development. Reuse success at pre-push only for the exact validated tree, checkout, tip, branch and destination in the same operation. Ordinary content pushes still run checks. Confirmed deletion-only updates send no content. Always require independent PR validation.

- The versioned conventions and installed skills must work before rebuilding. Dogfooding builds canonical package sources, installs the three skills as one versioned set with the compiled checkout CLI, and synchronizes the index using the canonical build skill support. Resource checks reuse that support for read-only index validation and freshness; no duplicate generator, global CLI, or published package is required.

Before: format generated SKILL.md copies until checks pass while their sources still differ. After: format canonical sources, rebuild and refresh through dogfooding, then run the shared check gate. A successful unit suite establishes the tested boundaries; inspect the actual package archive separately before claiming delivery inventory coverage.
