---
trigger:
  - Read when checking for state shared between callers.
  - Read when setting up fixtures, sharing factories or testing isolation between callers.
reviewedHash: '9e6b73c8a5973d792e6ce056430b71f5ddccd45a964fa7b35a5ca4ae99cd436f'
---

# Caller data isolation

Give each caller its own mutable data. A factory for a resource tree must create fresh nested lists and buffers. Returning a cached tree through a getter or copying only its outer object lets one caller's edits change the next caller's input.

Keep fixture setup explicit in each test. Use fresh literals for simple options such as `{ dryRun: true }` or `{ check: true }` and factories for reusable data. To test isolation, change a nested argument list and overwrite a byte in one result. Check that a second result and a subsequent call both retain the original arguments and bytes. A shallow copy would still share the list and buffer.
