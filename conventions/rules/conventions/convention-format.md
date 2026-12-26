---
trigger:
  - Read when creating or editing convention YAML, titles, filenames, or authored locations.
  - Read when defining triggers or validating default identities and review metadata.
  - Read when choosing the language of convention content or checking that its body is self-contained.
reviewedHash: '1053c8d80547c02240cbdb23831d87cda6262fefff1b319411aec8f3e3dbfee7'
---

# Convention format

Write project conventions, including installed defaults, at `conventions/rules/<topic>/<unique-name>.md`. Keep the canonical templates for distribution at `src/default-conventions/rules/<topic>/<unique-name>.md`. Choose exactly one project-defined topic directory. The title determines the filename, which must be unique across all topics. For example, if `api/errors.md` exists, naming a second rule `ui/errors.md` would cause a conflict. A rule titled “UI errors” can use `ui/ui-errors.md`.

Use English here. Other projects choose their language. Follow leading YAML frontmatter with one H1 matching the `.md` filename and a self-contained body. Headings in fenced examples count as literal data.

For example, `fixture-independence.md` contains the title `Fixture independence`, the full agreement and its example. A direction to “see the clock convention” leaves the rule incomplete. A rule about tool selection can name a skill by identity. Keep the decision self-contained and avoid links to other conventions or skills and dependencies on their procedures.

The only required YAML field is `trigger`, a list of one or more nonempty strings. Reassess which tasks need the rule on every review. Give distinct conditions precise items in their intended order, as in this fixture example.

```yaml
trigger:
  - Read when creating or changing test fixture factories.
  - Read when diagnosing state shared between fixture results.
```

One item suffices for a simple rule like lowercase `.snap`. Use `trigger: [Read when naming snapshot files.]`. The scalar `trigger: Read when naming snapshot files.` is invalid.

Allow two optional fields. Reject all other keys and invalid types or values.

- `defaultConvention` is a nonempty string unique across the project. Preserve it when moving, translating or editing a default. For example, a translated agreement with `defaultConvention: conventions-cli` keeps that identity even when its title and filename change. A similar title alone establishes no identity.
- `reviewedHash` is a SHA-256 digest of 64 lowercase hexadecimal characters. Preserve the last review hash during ordinary edits even when content, path or review policy changes make it stale. New conventions without a hash await their first review.
