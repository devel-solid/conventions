# Opaque snippet

Calling a trusted helper hides which virtual names it accepts. An internal parent segment can resolve safely, a sibling can share the root's text prefix, and even an absolute name under the root is forbidden. Concrete results expose these distinctions. Filesystem aliases lie outside this example.

## Before `archive-destinations.md`

````markdown inadequate/archive-destinations.md
---
trigger:
  - Read when choosing where to write a regular archive entry.
  - Read when implementing or reviewing normalization and containment checks for virtual archive entry names.
  - Read when handling a rejected archive destination or considering a fallback write path.
---

# Archive destinations

Keep every archive entry inside the bundle root. Use the shared destination helper so all writers enforce the same boundary:

```javascript
const destination = checkedDestination(bundleRoot, entry.name);
await writeFile(destination, entry.content);
```

Pass the original entry name to the helper before writing. Do not construct a destination by concatenating strings or bypass the helper for entries that appear safe. A rejected destination must stop that entry from being written.
````

## After `archive-destinations.md`

````markdown corrected/archive-destinations.md
---
trigger:
  - Read when choosing where to write a regular archive entry.
  - Read when implementing or reviewing normalization and containment checks for virtual archive entry names.
  - Read when handling a rejected archive destination or considering a fallback write path.
---

# Archive destinations

For regular archive files, pass the original virtual entry name to `checkedDestination` before writing. Entry names use `/` separators. Reject absolute names; resolve relative names against the bundle root, removing `.` and resolving `..` segments. Accept only a strict descendant of that root. The root itself is not a file destination.

For a bundle root of `/bundle`, the helper must produce these results:

```text
entry: images/../index.txt       destination: /bundle/index.txt
entry: ../bundle-old/index.txt  rejected: outside the bundle root
entry: /bundle/index.txt        rejected: absolute entry name
entry: .                        rejected: names the bundle root
```

An internal parent segment can still resolve inside the root. Conversely, `/bundle-old/index.txt` shares a text prefix with `/bundle` but is not its descendant. Do not substitute a string-prefix check or a blanket ban on `..` for the agreed relation.

Write only after the helper accepts the entry. A rejection must stop that entry from being written; do not fall back to the original name. This agreement concerns virtual regular-file entry names, not symbolic links or filesystem aliases.
````
