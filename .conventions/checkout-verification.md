---
trigger:
  - Read when changing behavior or choosing focused unit checks during implementation.
  - Read before reporting local changes ready for delivery.
  - Read when changing the shared check gate, pre-push checks, or CI validation.
  - Read when rebuilding canonical resources, refreshing installed skills, or checking convention and index freshness.
reviewedHash: '0c8492b7c38a091fe627cb5bff415aa1bae0d52dc74bff76b23c55ca8f6c51fa'
---

# Checkout verification

- Run focused tests while changing behavior. `pnpm run dev:test` runs the canonical tests directly from source without building the package. Run root `pnpm run dev:check` before reporting readiness. Keep pre-push and CI on the same gate for product and script structure, formatting, tests and read-only checks of authored conventions, the generated index and installed resource drift.

- Run the full check after dogfooding and before committing a release. Pre-push runs it again whenever any update sends content. Empty pushes and deletion-only pushes send no content. Always require independent PR validation.

- The versioned conventions and installed skills must work before rebuilding. `pnpm run dev:dogfood` builds the package and runs the checkout CLI installer once to refresh managed skills and synchronize the index. A missing default on reinstall requires explicit repair with the checkout CLI. `pnpm run dev:check-resources` previews installation, checks remaining health findings and independently checks the index against current inputs. Keep these checks read-only and use canonical support without a duplicate generator, global CLI or published package.

For example, formatting an installed SKILL.md in isolation leaves its source unchanged. Format the canonical source, refresh through dogfooding and rerun the shared checks. Report builds, local application and archive inspection separately. A passing unit suite alone cannot establish the package inventory, installation behavior or live provider results.
