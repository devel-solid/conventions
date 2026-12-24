---
trigger:
  - Read when deciding how to assess ownership and freshness during installation, diagnosis or synchronization.
  - Read when changing the generated AGENTS.md header, convention blocks, ordering, or file paths.
  - Read when validating conventions or planning index synchronization beside handwritten root instructions.
  - Read when assessing whether convention edits or review metadata changes should alter the index.
reviewedHash: 'b35dde0ab37ab32827eaf78a8283c0d454f5e480dd2ac60e8447128bd17b5648'
---

# Convention index

Build owns standalone generation and freshness checks for root `AGENTS.md`. Use one shared index plan for each view of the project during synchronization, installation, diagnosis and repair. Assess ownership and freshness from the same read. Verify the result after replacement and reassess the actual project after installation or repair. Preserve authored convention bytes, edits and deletions during synchronization.

This product generates leading YAML containing only `generatedBy: "@devel-solid/conventions"`, followed by `# AGENTS.md`. With no conventions, stop there. Otherwise generate one block per convention in file path order.

Use the source H1 as an H3, a `File:` line with the root-relative path in inline code and one bullet per trigger in authored order. Preserve the original language. Separate titles, file lines, lists and blocks with blank lines alone.

```markdown
### Fixture independence

File: `conventions/rules/testing/fixture-independence.md`

- Read when creating or changing test fixture factories.
- Read when diagnosing state shared between fixture results.
```

A single linked bullet would flatten both conditions. After splitting Testing into `fixture-independence.md` and `fixed-test-clocks.md`, regenerate from the final sources to replace the retired entry with two full blocks.

Validate `reviewedHash` and `defaultConvention` and omit both from the index. Metadata-only changes to these fields leave the index unchanged. Generation and validation never run the review filter, record reviews or clear receipts.

With valid conventions, `validate` succeeds without reading or changing handwritten root instructions. Even after an approved split, `sync`, `sync --dry-run` and `sync --check` plan replacement and require the generator identity on any existing index. Report `DOCUMENT_CONFLICT` and preserve handwritten or foreign files until adoption is authorized.
