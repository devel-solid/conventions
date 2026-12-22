---
trigger:
  - Read before producing, inspecting, copying, logging, or publishing content that may contain credentials, sensitive personal data, or secret-like values.
reviewedHash: '681de3e6e53de343f60ff779a69dd256005847c1f6b7a96c89a33aa7234876e4'
---

# Sensitive data

- Do not copy credentials, tokens, private keys, sensitive personal data, or secret-like values into commands, logs, tests, documentation, commits, or replies. Report the affected location and corrective action without reproducing the value.

For example, a configuration reader fails to open a token file. A useful diagnostic identifies the option and unreadable-file condition. Printing the environment or copying the token into a regression fixture would disclose unrelated private data and is unnecessary to explain the failure.
