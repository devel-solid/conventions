---
trigger:
  - Read when changing behavior or selecting tests for affected modules.
  - Read before reporting local changes ready for delivery.
  - Read when changing root checks, pre-push verification or CI validation.
  - Read when configuring workflow concurrency or cancellation for PR validation and publication.
  - Read when rebuilding resources, refreshing managed skills or checking convention and index freshness.
reviewedHash: '484c91d6be5c26ac26468ccec0e3c7183f925245b472c2059996910c26ade839'
---

# Checkout verification

Run focused tests during development. Use `pnpm dev:test` for all suites from source. Keep tests independent of generated files.

Run `pnpm dev:check` before reporting readiness, after refreshing local resources and before committing a release. Use this same full check for content-bearing pushes and independent PR validation. Include formatting, tests, the root manifest, module boundaries, command invocations, program and utility syntax, default rules, skill test coverage, authored conventions, the generated index and installed resource freshness. Run each suite once per invocation through `pnpm dev:test`.

For a push containing updates other than deletions, require a clean checkout before and after the full check, including the index and untracked files that Git reports. Every outgoing revision must resolve to the same Git tree as `HEAD`, and that tree must stay unchanged through validation. Two commits with the same tree can share one check. A different tree needs validation from a matching checkout.

Cancel superseded validations only within the same PR. Keep other PRs independent and queue publications without automatic cancellation. Interrupting an upload can leave its outcome unknown.

Use `pnpm dev:format` to format the checkout and `pnpm dev:check-format` to check it. Keep shared exclusions in `.prettierignore` so both commands skip generated files and managed skill copies.

The committed skills and rules must work before a rebuild. Keep resource checks read-only. Preview installation, report health and independently verify the index against the current inputs. Use canonical resources without a duplicate generator or global installation.

If only the generated index differs, synchronize it with `conventions-write`. A full refresh may replace installed skills unnecessarily.

For example, when an installed skill differs from its canonical source, review the source first. If needed, correct the source. Then run `pnpm dev:dogfood` to build the CLI and refresh managed resources in this checkout, and review the diff. The root `./install` prepares dependencies and hooks. Use `node src/cli.mjs doctor --fix` for explicit repair of missing defaults. Report build, refresh and archive inspection separately. Passing unit tests alone cannot verify distribution or publication.
