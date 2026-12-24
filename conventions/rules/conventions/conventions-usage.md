---
defaultConvention: conventions-usage
trigger:
  - Read before creating, reviewing or editing a project convention.
  - Read before auditing or reorganizing the convention collection.
  - Read before validating conventions or generating, updating or checking the AGENTS.md index.
---

# Conventions usage

Use the project's installed Conventions skills for convention work. Never bypass them by editing rules directly or hand-editing the generated `AGENTS.md` index.

- Use `conventions-write` to create, review or edit an individual rule.
- Use `conventions-optimize` to review the collection for overlapping responsibilities and apply an approved reorganization.
- Use `conventions-build` to validate rules, synchronize the index or check its freshness.

For example, to change when agents read a rule, update its triggers through `conventions-write` and synchronize the index through `conventions-build`. A change made only in the index disappears the next time it is generated.
