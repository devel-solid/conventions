---
trigger:
  - Read when changing canonical skill templates, asset assembly, or the packaged executable and support inventory.
  - Read before editing, replacing, or otherwise changing an installed managed skill copy.
  - Read when installing or refreshing managed skill copies from the compiled checkout CLI.
  - Read when adding runtime prerequisites or checking that distributed skills run offline with their complete support.
---

# Skill distribution

- Project generation is offline. Its real engine and complete executable closure belong to the build skill; the CLI uses its own packaged copy. Installed project scripts must run with Node.js and versioned project resources, without a global CLI, compiler, source checkout, implicit installation, Git, or network.

- Keep the three product skill sources under `skills/` and the shared implementation under `src/`. Builds derive complete distributed resources from those sources, independently of root installations. Install and version the root copies through the compiled checkout CLI. Never edit them manually or replace them with proxies, links, or another implementation. Keep the sole delivery skill, `conventions-publish`, local to this repository and outside the distributed inventory. Ordinary libraries and native tools are permitted dependencies. Include all distributed scripts and declared support files.

Package engines declare the Node.js requirement. Asset assembly stamps `metadata.generatedBy` and `metadata.generatorVersion` from the package's actual name/version; maintained sources stay unchanged.

- Replace disposable managed outputs from desired sources. Ship a single processing runtime and the complete third-party notices in Build. Distribute all three skills together. Before loading the runtime, Build and Optimize verify safe paths, matching stamped entries and the expected runtime digest. Report missing or mismatched support with repair guidance. Write requests validation directly from Build.

Before: a root-installed skill is edited by hand and its package source stays unchanged. The next installation loses that edit. After: edit the canonical source, build the assets, and refresh the root installation through the checkout CLI. Keep all referenced support in the shipped tree. Validate local links from each referring file, including transitive example links, so a present example index cannot hide a missing corrected convention. Complete-directory movement must preserve relative support links.
