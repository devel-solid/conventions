---
trigger:
  - Read when adding or changing public CLI commands, flags, help, or version output.
  - Read when deciding whether an agent operation belongs in the CLI or in a skill.
  - Read when changing installation, project health diagnostics or explicit repairs.
reviewedHash: 'b5fe9f13d039acb13155928b3c6b7e4e564a4b33f0df650e3cfc424586d225e6'
---

# CLI surface

Expose `install`, `doctor`, help and version. Both commands accept `--repo-root` and `--json`. Keep standalone validation and index generation in Build and leave semantic decisions to the relevant skill.

Use `install` to prepare the project and refresh the running package's skills. It creates missing defaults on first installation, synchronizes the index when safe and reports health on every run. Use `doctor` for read-only checks and `doctor --fix` for targeted repair. Only `install` and `doctor --fix` accept `--dry-run`.

For example, doctor can verify a default's identifier, structure and index entry. Determining whether a translation preserves all the original obligations requires semantic review. A wording difference alone never justifies a warning or replacement.
