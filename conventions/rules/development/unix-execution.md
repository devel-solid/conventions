---
trigger:
  - Read when choosing commands, shell syntax, or process launchers for development, CI, or release tooling.
  - Read when changing path handling, generated line endings, or assumptions about the host filesystem.
  - Read when declaring platform support or changing native dependency selection, examples, or package contents.
reviewedHash: 'e13a6ba42839491501058298aba6d3304e4fc17906cc0811f428ed8019dfedec'
---

# Unix execution

Support Linux and macOS with one Unix implementation. Keep the same commands and behavior on both. Do not branch on the host, probe for compatibility layers, or maintain adapters, examples or references for other platforms.

Prefer Node.js APIs for filesystem operations and pass arguments directly to executables. Use portable POSIX shell syntax and options when a shell is needed. Use `/` as the only path separator. Generate UTF-8 text with LF and preserve unrelated bytes in authored files.

For example, to compare two generated files, read their bytes with Node.js on both systems. Choosing different checksum programs based on the host adds two execution paths for the same comparison.
