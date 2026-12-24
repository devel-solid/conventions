---
trigger:
  - Read when deciding how to assess ownership and freshness during installation, diagnosis or synchronization.
  - Read when validating conventions or planning index synchronization beside handwritten root instructions.
reviewedHash: '5d2d4f6543973e3ccfb3eaf0274317d344668755eaeb9d0968dfb15ff371aa89'
---

# Index synchronization

Write and Optimize maintain root `AGENTS.md` after edits. Use one shared index plan for each view of the project during synchronization, installation, diagnosis and repair. Assess ownership and freshness from the same read. Verify the result after replacement and reassess the actual project after installation or repair. Preserve authored convention bytes, edits and deletions during synchronization.

Require leading YAML containing only `generatedBy: "@devel-solid/conventions"` to identify an existing generated index.

With valid conventions, input validation succeeds without reading or changing handwritten root instructions. Even after an approved split, synchronization requires the generator identity on any existing index. Report `DOCUMENT_CONFLICT` and preserve handwritten or foreign files until adoption is authorized.
