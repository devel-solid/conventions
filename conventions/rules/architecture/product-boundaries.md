---
trigger:
  - Read when organizing product entrypoints, commands, skills or shared modules under src/.
  - Read when counting production consumers or enforcing product import boundaries.
---

# Product boundaries

Keep the CLI entrypoint at `src/cli/cli.mjs`. It handles install, doctor, help and version. Only install and doctor load the engine. Keep install, doctor, sync and validate in their own modules under `src/cli/commands/`. Sync and validate are private skill operations. Keep operations callable with injected adapters. Product code must never import repository automation or tests.

Keep each distributed skill in `src/templates/skills/<name>/`. Keep default agreements in `src/templates/conventions/`. Each skill can use its own scripts and common product code. Never import another skill. For example, a validator used by Write and Optimize belongs in shared product code.

Share code in `src/cli/helpers/` only when at least two distinct production files use each named export. Count actual callers in product code, repository scripts and canonical skills. Trace aliases and runtime bindings to the caller. Repeated uses in one file count once. Ignore self-use, forwarding exports, tests and generated copies.

For example, if only install still uses a path check, move it into install. A test and a runtime re-export provide no reason to keep it shared.
