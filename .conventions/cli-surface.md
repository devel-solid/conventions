---
trigger:
  - Read when adding or changing public CLI commands, flags, help, or version output.
  - Read when deciding whether an agent operation belongs in the CLI or in a skill.
  - Read when changing what install creates, refreshes, or repairs.
reviewedHash: 'b5fe9f13d039acb13155928b3c6b7e4e564a4b33f0df650e3cfc424586d225e6'
---

# CLI surface

- The CLI exposes `install`, help and version. One repeatable installation prepares the convention directory and installs, refreshes or repairs the three product skills from the running package version. Agent operations belong to separately scoped skills and their deterministic scripts.

For example, auditing convention responsibilities belongs to conventions-optimize. Adding an `audit` public command to invoke agent judgment would move that operation into the wrong interface. `install` delivers its resources through the existing installer.
