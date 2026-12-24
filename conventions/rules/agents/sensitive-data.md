---
trigger:
  - Read before producing, inspecting, copying, logging, or publishing content that may contain credentials, sensitive personal data, or secret-like values.
reviewedHash: '5994de94161d5a68393232163eb05209562cbde98022976dd1773943c97952b1'
---

# Sensitive data

- Do not copy credentials, tokens, private keys, sensitive personal data, or secret-like values into commands, logs, tests, documentation, commits, or replies. Report the affected location and corrective action without reproducing the value.

For example, a configuration reader fails to open a token file. A useful diagnostic identifies the option and unreadable-file condition. Printing the environment or copying the token into a regression fixture would disclose unrelated private data and is unnecessary to explain the failure.
