---
trigger:
  - Read when creating or editing convention YAML, titles, filenames, or authored locations.
  - Read when defining a convention's trigger list or validating optional review metadata.
  - Read when choosing the language of convention content or checking that its body is self-contained.
---

# Convention format

Author final conventions directly in `.conventions/**/*.md`, preserving the leading YAML `trigger`, H1, and body. Keep this repository's authored guidance in English; other projects choose their content's language.

- Conventions are self-contained rules. They cannot depend on, link to, or route procedures through other conventions or skills. Final conventions require a `trigger` list containing one or more nonempty strings in leading YAML frontmatter and one canonical H1 with a matching `.md` filename. A scalar trigger is invalid even when only one condition applies. The only optional frontmatter field is `reviewedHash` (64 lowercase SHA-256 hexadecimal characters). Trigger-only conventions remain valid. Unknown fields and invalid types or values are rejected.

Define the trigger items from the situations that need the convention's agreement. Separate distinct conditions into precise items, preserving their intended order; retain a single item when it provides adequate coverage. Reassess those conditions when reviewing a convention instead of merely wrapping an old trigger in a list. For example, a convention governing fixture factories and their nested mutable state could use:

```yaml
trigger:
  - Read when creating or changing test fixture factories.
  - Read when diagnosing state shared between fixture results.
```

By contrast, a convention that only chooses the lowercase `.snap` extension may need just `trigger: [Read when naming snapshot files.]`. Both are lists; `trigger: Read when naming snapshot files.` is the inadequate scalar form.

For example, the title `Fixture independence` belongs in `fixture-independence.md` and its trigger identifies fixture-factory changes. The body contains the complete fixture agreement and its example. Replacing it with "see the clock convention" would lose self-containment. An example fence may show a second H1 as literal data; the final live document still has one canonical H1.

The optional hash describes a past completed review. Preserve it during ordinary edits. A change to the content, path or review policy makes the receipt stale. A new convention without a receipt is pending its first refactoring review.
