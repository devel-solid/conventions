# Abstract technical rule

A team replacing inclusive byte ranges needs to know who processes the boundary byte. Adjacent chunks make a gap or overlap visible. Showing equal and reversed endpoints side by side also distinguishes a valid empty range from invalid input.

## Before `byte-ranges.md`

```markdown inadequate/byte-ranges.md
---
trigger:
  - Read when defining or consuming internal byte-range endpoints and lengths.
  - Read when validating empty or reversed byte ranges.
  - Read when splitting adjacent byte chunks or adapting code that uses inclusive endpoints.
---

# Byte ranges

Use half-open intervals `[start, end)` for internal byte ranges. This representation makes length calculation and composition straightforward: the length is `end - start`, and adjacent ranges can share a boundary without overlapping.

Keep endpoints valid byte offsets and preserve half-open semantics when passing ranges between helpers. Do not mix inclusive and exclusive range conventions in the processing pipeline. Empty ranges and invalid ranges should be handled consistently with the representation.
```

## After `byte-ranges.md`

```markdown corrected/byte-ranges.md
---
trigger:
  - Read when defining or consuming internal byte-range endpoints and lengths.
  - Read when validating empty or reversed byte ranges.
  - Read when splitting adjacent byte chunks or adapting code that uses inclusive endpoints.
---

# Byte ranges

Represent internal byte ranges as `[start, end)`: include `start` and exclude `end`. Both endpoints are nonnegative integer offsets, and `end` must be at least `start`. The range's length is `end - start`.

| Range    | Selected byte offsets | Meaning                     |
| -------- | --------------------- | --------------------------- |
| `[4, 7)` | 4, 5, 6               | Three bytes; 7 is excluded. |
| `[7, 9)` | 7, 8                  | Two bytes starting at 7.    |
| `[4, 4)` | None                  | A valid empty range.        |
| `[7, 4)` | Rejected              | The end precedes the start. |

When splitting `[4, 9)` at 7, use `[4, 7)` and `[7, 9)`. The shared endpoint is the first byte of the second chunk, so every byte is processed once. Starting the second chunk at 8 would skip byte 7; ending the first chunk at 8 would include byte 7 twice if the second still starts at 7.
```
