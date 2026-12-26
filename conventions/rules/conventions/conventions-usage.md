---
defaultConvention: conventions-usage
trigger:
  - Read before creating, reviewing or editing a project convention.
  - Read before auditing or reorganizing the convention collection.
  - Read before validating conventions or checking the freshness of AGENTS.md.
  - Read before synchronizing the AGENTS.md index after convention edits.
reviewedHash: 'cbb082eaef554808d245e8ab7e1abeeda53851e89f72571d8d73d7df739b9ce3'
---

# Conventions usage

Use the project's installed Conventions skills for convention work. Never bypass them by editing rules directly or hand-editing the generated `AGENTS.md` index.

- Use `conventions-write` to create, review or edit an individual rule.
- Use `conventions-optimize` to review the collection for overlapping responsibilities and apply an approved reorganization.

Both skills validate the rules and synchronize `AGENTS.md` once after all authorized edits unless synchronization is explicitly excluded. Use `node src/cli.mjs doctor` to check project health and index freshness without changing files. Reserve `node src/cli.mjs doctor --fix` for explicit repairs because it can also restore missing defaults.

For example, to change when agents read a rule, update its triggers through `conventions-write`. The skill updates the index automatically. A change made only in the index disappears the next time it is generated.
