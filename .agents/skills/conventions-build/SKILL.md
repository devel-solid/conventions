---
name: conventions-build
description: Validate authored conventions and update the AGENTS.md index in a
  Conventions project. Use for offline checks, generation previews,
  synchronization, and freshness checks.
license: MIT
metadata:
  generatedBy: "@devel-solid/conventions"
  generatorVersion: 3.0.3
---

# Build project instructions

Identify the project root. The [private script](scripts/build-agents.mjs) runs offline with Node.js and project files.

```sh
node <this-skill>/scripts/build-agents.mjs validate --repo-root <root> --json
node <this-skill>/scripts/build-agents.mjs sync --repo-root <root> --dry-run --json
node <this-skill>/scripts/build-agents.mjs sync --repo-root <root> --json
node <this-skill>/scripts/build-agents.mjs sync --repo-root <root> --check --json
```

Use `validate` to check inputs independently of root instructions. Every rule must follow `conventions/rules/<topic>/<unique-name>.md`, with exactly one project-defined topic directory and a filename unique across all topics. Check nonempty trigger lists, H1 and filename agreement, links, safe paths and valid optional metadata. Each `defaultConvention` value must be a nonempty string unique across the collection. Report duplicate claims with their paths and leave them intact. Leave third-party skills untouched.

Run `sync` once for authorized generation after all authors finish. It validates inputs, checks ownership, applies the plan and verifies the resulting index. Use preview when requested or needed for inspection. Use `sync --check` for a separate freshness check. A request for validation or preview alone authorizes no writes. The coordinator handles the combined result after delegation.

Only an absent file or a YAML header containing exactly `generatedBy: "@devel-solid/conventions"` permits generation. The index has that header, `# AGENTS.md` and one path-ordered block per convention with its H3 title, `File:` path and trigger bullets in original order and language. Empty collections keep the header and title. Sync preserves convention bytes and omits `defaultConvention` and `reviewedHash` from the index.

The CLI also checks for safe index updates during `conventions install` and `conventions doctor --fix`. Use this skill's offline commands for standalone validation and synchronization. They never create missing defaults.

Report changes and diagnostics. Exit 0 means success, 1 means freshness drift, 2 means invalid input, usage or conflict, and 3 means operational failure. Report completed and pending effects and retry from current inputs after fixing the cause. Missing support needs `conventions install`. Discover conventions-write for drafting and conventions-optimize for semantic review by project identity.

Read [diagnostics and examples](references/diagnostics.md) for conflicts, unexpected output, invalid links or limits of structural validation.
