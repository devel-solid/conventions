---
trigger:
  - Read when creating or editing convention YAML, titles, filenames, or authored locations.
  - Read when defining a convention's trigger list or validating optional review metadata.
  - Read when choosing the language of convention content or checking that its body is self-contained.
reviewedHash: '939562b7eafd61b7a606b034c3c898c01810dc5a0f381883feaca6ab90ebe105'
---

# Convention format

Write final conventions in `.conventions/**/*.md`. Use English here. Other projects choose their language. Follow leading YAML frontmatter with one H1 matching the `.md` filename and a self-contained body. Headings in fenced examples count as literal data.

For example, `fixture-independence.md` contains the title `Fixture independence`, the full agreement and its example. A direction to “see the clock convention” leaves the rule incomplete. Never link to, depend on or route procedures through other conventions or skills.

The only required YAML field is `trigger`, a list of one or more nonempty strings. Reassess which tasks need the rule on every review. Give distinct conditions precise items in their intended order, as in this fixture example.

```yaml
trigger:
  - Read when creating or changing test fixture factories.
  - Read when diagnosing state shared between fixture results.
```

One item suffices for a simple rule like lowercase `.snap`. Use `trigger: [Read when naming snapshot files.]`. The scalar `trigger: Read when naming snapshot files.` is invalid.

The only optional field is `reviewedHash`, a SHA-256 digest of 64 lowercase hexadecimal characters. Reject unknown fields and invalid types or values. Preserve the last review hash during ordinary edits even when content, path or review policy changes make it stale. New conventions without a hash await their first review.
