# Undefined exception

This team allows an alias only for a supported shipped spelling still used by a maintained caller. Compare a real dependency with an unreleased prototype and give the qualifying alias an expiry. Keep the exception beside the rule so readers can decide whether the alias may exist.

## Before `public-option-aliases.md`

```markdown inadequate/public-option-aliases.md
---
trigger:
  - Read when choosing or renaming the canonical spelling of a public command option.
  - Read when deciding whether to add or retain a compatibility alias for an old option spelling.
  - Read when deciding when an existing option alias should be removed.
  - Read when updating option documentation or changing callers that still use an old spelling.
---

# Public option aliases

Give each public command option one canonical spelling. Use that spelling in documentation and when changing callers so new usage converges on the same interface.

Keep an old spelling as an alias where compatibility requires it. Avoid unnecessary aliases, and remove compatibility aliases when they are no longer needed. Document the preferred spelling clearly so callers can migrate without confusion.
```

## After `public-option-aliases.md`

```markdown corrected/public-option-aliases.md
---
trigger:
  - Read when choosing or renaming the canonical spelling of a public command option.
  - Read when deciding whether to add or retain a compatibility alias for an old option spelling.
  - Read when deciding when an existing option alias should be removed.
  - Read when updating option documentation or changing callers that still use an old spelling.
---

# Public option aliases

Give each public option one canonical spelling. Use it in documentation and in newly changed callers.

Retain an old spelling as a temporary compatibility alias only when both conditions hold:

- It was shipped in a release the team still supports.
- A maintained caller still uses it.

Keep a qualifying alias through the current major version and remove it in the next major version. Its continued use does not extend that endpoint.

For example, version 2.6 replaces `--destination` with `--output-dir`. Version 2.5 shipped `--destination`, remains supported, and a maintained automation still passes it. Retain `--destination` as an alias in version 2 and remove it in version 3; new documentation uses `--output-dir`.

If `--dest` existed only on an unreleased prototype branch, it does not qualify, even if that branch's author prefers it. There is no supported shipped caller to preserve, so expose only the canonical spelling.
```
