---
trigger:
  - Read before selecting a browser for opening or interacting with a web page.
  - Read when an integrated browser is unavailable, fails, or lacks a needed capability.
  - Read before switching to a host browser or inferring permission for fallback from missing session capabilities.
reviewedHash: '8bc40359d279c804d2376e6a6e564358b9dd03e26d5dd1d6561cdd328b2e411f'
---

# Integrated browser preference

When browser interaction is needed, select the integrated Codex browser (`iab`) on the first attempt. A dedicated capability that completes the task directly needs no browser.

If a concrete limitation prevents completion, explain the limitation, identify the alternative browser and its intended use, and obtain explicit permission before listing its tabs, reading them or interacting with it. Stay within the authorized scope. Continue independent work while waiting.

For example, an existing session in a host browser may save a sign-in step. That convenience alone does not authorize reading its tabs. If the integrated browser cannot complete the required step, describe the blocked step and request permission for that specific fallback.
