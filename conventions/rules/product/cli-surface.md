---
trigger:
  - Read when adding or changing public CLI commands, flags, help, or version output.
  - Read when deciding whether an agent operation belongs in the CLI or in a skill.
  - Read when changing installation, project health diagnostics or explicit repairs.
  - Read when classifying project health findings or setting command exit codes.
reviewedHash: 'b5fe9f13d039acb13155928b3c6b7e4e564a4b33f0df650e3cfc424586d225e6'
---

# CLI surface

Expose `install`, `doctor`, help and version. Both commands accept `--repo-root` and `--json`. Keep semantic decisions, validation before editing and synchronization after editing in the relevant skill. A routine edit must never invoke installation or repair to update the index because those operations can replace other resources.

Use `install` to prepare the project and refresh the running package's skills. It creates missing defaults on first installation, synchronizes the index when safe and reports health on every run. Use `doctor` for read-only checks and `doctor --fix` for targeted repair. Only `install` and `doctor --fix` accept `--dry-run`.

For example, doctor can verify a default's identifier, structure and index entry. Determining whether a translation preserves all the original obligations requires semantic review. A wording difference alone never justifies a warning or replacement.

Use the same health assessment for install and doctor. Check managed skill identities, versions and required support, valid conventions, unique default identifiers, root index ownership and freshness, and exact product skill registrations in `skills-lock.json`. Preserve unrelated registrations. Report actionable findings even when no files change.

Doctor returns the highest applicable status. Healthy projects return 0. Missing defaults, outdated skills, absent, stale or protected indexes and product lockfile registrations yield warnings (1). Missing or incomplete skills, invalid inputs and conflicts yield errors (2). Operational failures take precedence (3). For repairs assess the remaining findings. Both commands reject invalid usage and blocking ownership conflicts with 2.

For example, after refreshing skills in a project with an invalid convention, install exits 0 and reports the input error. Doctor exits 2. An I/O failure during the final assessment makes either command exit 3 even if all planned writes completed.
