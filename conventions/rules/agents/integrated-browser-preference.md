---
trigger:
  - Read before selecting a browser for opening or interacting with a web page.
  - Read when an integrated browser is unavailable, fails, or lacks a needed capability.
  - Read before switching to a host browser or inferring permission for fallback from missing session tools.
reviewedHash: '0e56aa0a5c4139f5b921626c9bca750c466f9c28afc57d8891394986c8f0ab67'
---

# Integrated browser preference

When browser interaction is needed, follow the user's explicit browser choice. Otherwise prefer the browser integrated into the agent's environment for better inspection, control and task continuity. A dedicated tool that completes the task directly needs no browser.

Identify capabilities from available tools and environment instructions regardless of vendor or tool name.

- Use the integrated browser when available. Use the host browser directly if the environment provides no integrated browser.
- If the integrated browser is unavailable in this session, fails or lacks a required capability, pause the browser step and explain the impediment. Obtain explicit authorization before switching to the host browser. Reuse prior authorization within its scope and continue independent work while waiting.
- If the environment's capabilities remain unclear, ask the user before assuming host access is authorized.

For example, a session exposing only host controls may still run in an environment that documents an integrated browser. Explain its unavailability and ask before switching. A missing tool alone grants no permission. In a documented host-only environment, use those controls directly.
