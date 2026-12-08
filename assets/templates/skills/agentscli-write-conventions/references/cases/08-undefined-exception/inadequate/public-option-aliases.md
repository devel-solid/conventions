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
