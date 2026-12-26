---
trigger:
  - Read when changing behavior or selecting tests for affected modules.
  - Read before reporting local changes ready for delivery.
  - Read when changing root checks, pre-push verification or CI validation.
  - Read when rebuilding resources, refreshing managed skills or checking convention and index freshness.
reviewedHash: '4a3a7181fac9ccbbc284e0c8395c006c3d71a413fca2033be16b3ce3c480a2dc'
---

# Checkout verification

Run focused tests during development. Use `pnpm tools repository test` for all suites from source. Keep tests independent of generated files.

Run `pnpm tools repository check` before reporting readiness, after refreshing local resources and before committing a release. Use this same full check for content-bearing pushes and independent PR validation. Include formatting, tests, the root manifest, module boundaries, command invocations, utility syntax, default rules, skill test coverage, authored conventions, the generated index and installed resource freshness. Run each suite once per invocation through the shared test runner.

Use `pnpm tools repository format` to format the checkout and `pnpm tools repository format --check` to check it. Keep shared exclusions in `.prettierignore` so both commands skip generated files and managed skill copies.

The committed skills and rules must work before a rebuild. Keep resource checks read-only. Preview installation, report health and independently verify the index against the current inputs. Use canonical resources without a duplicate generator or global installation.

For example, formatting an installed skill leaves the source unchanged. Correct the canonical source, run `pnpm tools repository dogfood` to build the CLI and refresh managed resources in this checkout, and review the diff. The root `./install` prepares dependencies and hooks. Use `node src/cli.mjs doctor --fix` for explicit repair of missing defaults. Report build, refresh and archive inspection separately. Passing unit tests alone cannot verify distribution or publication.
