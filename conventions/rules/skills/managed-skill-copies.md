---
trigger:
  - Read before editing, replacing, or otherwise changing an installed managed skill copy.
  - Read when installing or refreshing managed skill copies from the checkout CLI.
reviewedHash: '911d7ca105bacaaf36fefd73f8e3688694331908309df1966e91afa5f8217e55'
---

# Managed skill copies

Install independent copies under `.agents/skills/<name>/`.

Refresh and version the root copies through the checkout CLI. For example, fix a broken example link in the canonical source, rebuild and refresh. Editing a managed copy loses the fix on reinstall. Never substitute links, proxies or another implementation for generated files.
