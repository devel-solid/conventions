---
trigger:
  - Read when choosing utility imports, exports, aliases or re-exports.
reviewedHash: 'e97c38071e58d2763179c1ac81dbdf72fe751c7616a0c630ce978f44aa12736e'
---

# Utility exports

Use named imports for utilities. Export named functions, factories, classes and primitive constants. Apply the same rule to aliases and re-exports. Keep instances private, even when frozen or bound with `const`. Freezing a string leaves a primitive. An array returned by `map` remains an instance. For example, expose `isTestPath(path)` and keep the regular expression behind the predicate. Callers need the classification alone.
