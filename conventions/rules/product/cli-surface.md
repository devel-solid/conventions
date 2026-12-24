---
trigger:
  - Read when adding or changing public CLI commands, flags, help, or version output.
  - Read when deciding whether an agent operation belongs in the CLI or in a skill.
  - Read when changing the scope of installation, diagnosis or explicit repairs.
reviewedHash: '470e36201717dd72679dd46caebc7dde75e30845441c3cb3e31030c6e24aff7a'
---

# CLI surface

Expose `install`, `doctor`, help and version. Both commands accept `--repo-root` and `--json`. Keep semantic decisions, validation before editing and synchronization after editing in the relevant skill. A routine edit must never invoke installation or repair to update the index because those operations can replace other resources.

Use `install` to prepare the project and refresh the running package's skills. It creates missing defaults on first installation, synchronizes the index when safe and reports health on every run. Use `doctor` for read-only checks and `doctor --fix` for targeted repair. Only `install` and `doctor --fix` accept `--dry-run`.
