---
trigger:
  - Read when changing behavior or selecting tests for affected modules.
  - Read before reporting local changes ready for delivery.
  - Read when changing root checks, pre-push verification or CI validation.
  - Read when rebuilding resources, refreshing managed skills or checking convention and index freshness.
reviewedHash: '4a3a7181fac9ccbbc284e0c8395c006c3d71a413fca2033be16b3ce3c480a2dc'
---

# Checkout verification

Run focused tests during development. Use `pnpm dev:test` for all suites from source. Keep tests independent of generated files.

Run `pnpm dev:check` before reporting readiness, after refreshing local resources and before committing a release. Use this same full check for content-bearing pushes and independent PR validation. Include formatting, tests, the root manifest, module boundaries, command invocations, program and utility syntax, default rules, skill test coverage, authored conventions, the generated index and installed resource freshness. Run each suite once per invocation through `pnpm dev:test`.

Use `pnpm dev:format` to format the checkout and `pnpm dev:check-format` to check it. Keep shared exclusions in `.prettierignore` so both commands skip generated files and managed skill copies.

The committed skills and rules must work before a rebuild. Keep resource checks read-only. Preview installation, report health and independently verify the index against the current inputs. Use canonical resources without a duplicate generator or global installation.

If only the generated index differs, synchronize it with `conventions-write`. A full refresh may replace installed skills unnecessarily.

For example, when an installed skill differs from its canonical source, review the source first. If needed, correct the source. Then run `pnpm dev:dogfood` to build the CLI and refresh managed resources in this checkout, and review the diff. The root `./install` prepares dependencies and hooks. Use `node src/cli.mjs doctor --fix` for explicit repair of missing defaults. Report build, refresh and archive inspection separately. Passing unit tests alone cannot verify distribution or publication.
