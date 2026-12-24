---
trigger:
  - Read when changing the generated AGENTS.md header, convention blocks, ordering, or file paths.
  - Read when assessing whether convention edits or review metadata changes should alter the index.
reviewedHash: '28a33650a38949cc888775088a850a87929996a91b80342c429d12ddc8329a55'
---

# Convention index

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
