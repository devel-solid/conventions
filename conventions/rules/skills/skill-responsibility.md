---
trigger:
  - Read when defining a skill's operation, activation description, or completion evidence.
  - Read when deciding whether a proposed procedure belongs to that operation or introduces a separate outcome.
reviewedHash: '17d5dc7af241ac0fb07918398033a5c869d210ec26856e283c7c70809aa55130'
---

# Skill responsibility

Use the available skill creation guidance. Each skill performs one coherent operation. Its description states what activates it and what it changes; validate inputs needed by that operation before writes.

For example, `conventions-write` owns drafting within a responsibility, while `conventions-optimize` owns structural diagnosis and reorganization of existing conventions. Auditing, proposing, applying an approved reorganization, and verifying preservation are stages of the refactoring outcome. Each skill validates its inputs and maintains the index as part of its own edits. Adding npm publication would introduce an independently requested outcome.

Before: "Maintain project knowledge" attracts writing, indexing, publication, and arbitrary cleanup. After: "Refactor convention responsibilities" identifies the structural outcome and its approval boundary. Its completion evidence includes the preserved agreements and final discovery entries, not merely successful tool calls.
