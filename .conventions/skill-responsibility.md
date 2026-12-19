---
trigger:
  - Read when defining a skill's operation, activation description, or completion evidence.
  - Read when deciding whether a proposed procedure belongs to that operation or introduces a separate outcome.
---

# Skill responsibility

Use the available skill creation guidance. Each skill performs one coherent operation. Its description states what activates it and what it changes; validate inputs needed by that operation before writes.

For example, conventions-write owns drafting within a responsibility; conventions-optimize owns structural diagnosis and reorganization of existing conventions; conventions-build owns mechanical validation and index generation. Auditing, proposing, applying an approved reorganization, and verifying preservation are stages of the refactoring outcome. Adding npm publication to that skill would introduce an independently requested outcome.

Before: "Maintain project knowledge" attracts writing, indexing, publication, and arbitrary cleanup. After: "Refactor convention responsibilities" identifies the structural outcome and its approval boundary. Its completion evidence includes the preserved agreements and final discovery entries, not merely successful tool calls.
