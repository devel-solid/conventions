---
trigger:
  - Read before changing an interface, input format, resource identity or repository layout.
  - Read when considering backward compatibility, migration support or cleanup of retired resources.
  - Read when reviewing callers, tests, documentation or examples after a contract change.
reviewedHash: '48f5409f66f210187e5d056cf9ac8072fa8e80675326fb57123073630785f20a'
---

# Current contract only

Support only the current contract in product code and repository automation. Update all project-owned callers, tests, examples and instructions in the same change. Remove superseded behavior and references. Reject compatibility aliases, adapters for earlier versions, fallback readers, version-specific branches, converters, migration guides and cleanup of retired resources.

For example, when an option changes, update every maintained invocation and the help text together. Test the current spelling and verify that an unknown option fails the normal usage check. Keeping a second spelling until the next release would preserve two contracts.

Preserve authored data and resources outside current ownership. Validate active inputs against the current schema. Keep normal refresh and repair of active resources, supported runtime checks, provenance, release history and integrity verification. A version mismatch can identify a resource that needs refresh without selecting a different implementation.
