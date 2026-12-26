---
trigger:
  - Read when choosing commands, shell syntax, or process launchers for development, CI, or release scripts.
  - Read when changing path handling, generated line endings, or assumptions about the host filesystem.
  - Read when declaring platform support or changing native dependency selection, examples, or package contents.
reviewedHash: '8866e34ff0dd0788dfd596bb6ed65599510ee3cee2d00d720cf90902f32f3203'
---

# Unix execution

Support Linux and macOS with one Unix implementation. Keep the same commands and behavior on both. Do not branch on the host, probe for compatibility layers, or maintain adapters, examples or references for other platforms.

Prefer Node.js APIs for filesystem operations and pass arguments directly to executables. Use portable POSIX shell syntax and options when a shell is needed. Use `/` as the only path separator. Generate UTF-8 text with LF and preserve unrelated bytes in authored files.

For example, to compare two generated files, read their bytes with Node.js on both systems. Choosing different checksum programs based on the host adds two execution paths for the same comparison.
