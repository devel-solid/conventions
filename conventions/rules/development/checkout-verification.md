---
trigger:
  - Read when changing behavior or choosing a package test or dependent test selection.
  - Read before reporting local changes ready for delivery.
  - Read when changing root checks, pre-push verification or CI validation.
  - Read when rebuilding resources, refreshing managed skills or checking convention and index freshness.
reviewedHash: '0c8492b7c38a091fe627cb5bff415aa1bae0d52dc74bff76b23c55ca8f6c51fa'
---

# Checkout verification

Run focused tests during development. For example, `pnpm --filter ...conventions-utils test` includes the shared package and its dependents. Run `pnpm test` for all authored suites directly from source without building. Keep tests independent of generated files.

Run `pnpm check` before reporting readiness, after refreshing local resources and before committing a release. Use the same full check for content-bearing pushes and independent PR validation. Include formatting, package boundaries, tests, authored conventions, the generated index and installed skill freshness. Use pnpm's task graph so package checks wait for their tests and each suite runs once. Empty and deletion-only pushes send no content.

Use `pnpm format` to format the checkout and `pnpm format:check` to check it. Keep shared exclusions in `.prettierignore` so both commands skip generated files and managed skill copies.

The committed skills and rules must work before a rebuild. Keep the CLI package's resource checks read-only. Preview installation, report health and independently verify the index against the current inputs. Use canonical resources without a duplicate generator or global installation.

For example, formatting an installed skill leaves the source unchanged. Correct the canonical source, run `pnpm --filter @devel-solid/conventions --fail-if-no-match run dogfood` to build and apply the checkout installer once, and review the diff. Use explicit checkout CLI repair for a missing default on reinstall. Report build, refresh and archive inspection separately. Passing unit tests alone cannot verify distribution or publication.
