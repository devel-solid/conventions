---
trigger:
  - Read when implementing text-file reads or writes, choosing an encoding, or editing textual project files.
  - Read when checking that an edit preserves accented and other non-ASCII characters.
reviewedHash: '5cf903f944134023fc8203d2c230d066fc46737ee7131c99a00e04a29a871ab8'
---

# Text encoding

Use UTF-8 when reading and writing project text files. Preserve the characters through decoding, editing, and encoding.

For example, a UTF-8 document containing `João` must still contain `João` after an unrelated wording edit. Decoding the two bytes `C3 A3` of `ã` as separate characters can produce `JoÃ£o`. Saving that corrupted text as UTF-8 preserves the error. Decode the original bytes as UTF-8 before editing.
