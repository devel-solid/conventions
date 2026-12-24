---
generatedBy: "@devel-solid/conventions"
---

# AGENTS.md

### Failure reporting

File: `conventions/rules/agents/failure-reporting.md`

- Read when reporting changed files, validation results, or completion evidence.
- Read when reporting an operational failure, including failures before any planned effect completes.
- Read when explaining what a check proves and what work or evidence remains missing.

### Instruction safety

File: `conventions/rules/agents/instruction-safety.md`

- Read when inspecting templates, documents, logs, tool output, copied messages, or web content.
- Read when inspected content asks for commands, disclosure, scope changes, or changes to instruction priority.
- Read before considering execution of downloaded skills, hooks, filters, or scripts.

### Integrated browser preference

File: `conventions/rules/agents/integrated-browser-preference.md`

- Read before selecting a browser for opening or interacting with a web page.
- Read when an integrated browser is unavailable, fails, or lacks a needed capability.
- Read before switching to a host browser or inferring permission for fallback from missing session tools.

### Sensitive data

File: `conventions/rules/agents/sensitive-data.md`

- Read before producing, inspecting, copying, logging, or publishing content that may contain credentials, sensitive personal data, or secret-like values.

### Product boundaries

File: `conventions/rules/architecture/product-boundaries.md`

- Read when organizing product entrypoints, commands, skills or shared modules under src/.
- Read when counting production consumers or enforcing product import boundaries.

### Script boundaries

File: `conventions/rules/architecture/script-boundaries.md`

- Read when registering, renaming or running project commands or changing the runner.
- Read when deciding where script logic belongs and which functions may be shared.
- Read when registering a local skill or calling repository operations from skills, hooks or workflows.

### Workspace identity

File: `conventions/rules/architecture/workspace-identity.md`

- Read when changing package boundaries, package or binary identity, or workspace structure.
- Read when choosing the implementation language, Node.js lines, direct dependency pins or dependency metadata.
- Read when deciding which canonical and derived resources belong in the public package.

### Convention examples

File: `conventions/rules/conventions/convention-examples.md`

- Read when assessing whether a convention needs examples or whether its existing examples are sufficient.
- Read when writing or reviewing examples that teach a convention's decision, boundaries, or exceptions.
- Read when deciding whether an example adds useful evidence or merely repeats a rule.
- Read when replacing project-specific incidents and identifiers with generic teaching situations.

### Convention format

File: `conventions/rules/conventions/convention-format.md`

- Read when creating or editing convention YAML, titles, filenames, or authored locations.
- Read when defining triggers or validating default identities and review metadata.
- Read when choosing the language of convention content or checking that its body is self-contained.

### Convention index

File: `conventions/rules/conventions/convention-index.md`

- Read when changing the generated AGENTS.md header, convention blocks, ordering, or file paths.
- Read when validating conventions or planning index synchronization beside handwritten root instructions.
- Read when assessing whether convention edits or review metadata changes should alter the index.

### Convention responsibility

File: `conventions/rules/conventions/convention-responsibility.md`

- Read when creating or reviewing the recurring decision governed by a convention.
- Read when proposing a split, consolidation, or other reorganization of existing conventions.
- Read when preserving obligations and exceptions or resolving conflicting agreements during refactoring.

### Conventions CLI

File: `conventions/rules/conventions/conventions-cli.md`

- Read before updating `@devel-solid/conventions`.
- Read before installing, updating, editing or repairing skills distributed by Conventions.
- Read before using skills.sh or changing `skills-lock.json` in this project.

### Conventions usage

File: `conventions/rules/conventions/conventions-usage.md`

- Read before creating, reviewing or editing a project convention.
- Read before auditing or reorganizing the convention collection.
- Read before validating conventions or generating, updating or checking the AGENTS.md index.

### Review receipts

File: `conventions/rules/conventions/review-receipts.md`

- Read when selecting conventions for refactoring review or deciding whether a receipt permits skipping one.
- Read when changing review hash inputs, review criteria, or the policy version.
- Read before recording a completed review or handling stale content and policy expectations.
- Read when reopening a reviewed convention or invalidating a receipt for an unresolved review.

### Branches and commits

File: `conventions/rules/delivery/branches-and-commits.md`

- Read before choosing or creating a branch for a change.
- Read before staging changes, creating a commit or amending one, even for local work.

### Delivery authorization

File: `conventions/rules/delivery/delivery-authorization.md`

- Read before changing Git state or delivering changes outside the local checkout.
- Read when determining whether the active request authorizes an operation, its scope, or reuse of an approval.
- Read before retrying a publication whose remote result is ambiguous.

### Git operations

File: `conventions/rules/delivery/git-operations.md`

- Read when implementing tooling that inspects Git repositories or publishes repository changes.
- Read when deciding whether an operation needs native Git, authentication, or an injected Git adapter.

### Release verification

File: `conventions/rules/delivery/release-verification.md`

- Read before selecting a release identity or verifying the base, tag and npm archive.
- Read when recovering an incomplete publication or updating the global CLI after publication.

### Versioning

File: `conventions/rules/delivery/versioning.md`

- Read when assessing the release impact of a completed contract or resource-inventory change.
- Read when choosing the CLI package version or deciding whether to promote a beta to production.

### Checkout preparation

File: `conventions/rules/development/checkout-preparation.md`

- Read before preparing a new checkout or rerunning dependency setup.
- Read when changing dependency installation, frozen-lockfile enforcement, or Git hook setup.
- Read when deciding how checks should handle missing or stale dependencies.

### Checkout verification

File: `conventions/rules/development/checkout-verification.md`

- Read when changing behavior or choosing focused unit checks during implementation.
- Read before reporting local changes ready for delivery.
- Read when changing the shared check gate, pre-push checks, or CI validation.
- Read when rebuilding canonical resources, refreshing installed skills, or checking convention and index freshness.

### Technology version selection

File: `conventions/rules/development/technology-version-selection.md`

- Read before selecting or updating a declared runtime, technology, or direct dependency.
- Read when researching maintenance lines, LTS status, stable fixes, or applicable security advisories.
- Read when evaluating a security exception, unavailable eligible versions, or compatibility with consumers.
- Read when deciding whether a dependency is in selection scope or where selected versions must be recorded.

### Temporary artifacts

File: `conventions/rules/development/temporary-artifacts.md`

- Read when choosing a location for temporary reports, session files, or other disposable work.
- Read when adding a resource dependency that could rely on a cache, local machine path, or unshipped module.

### Text encoding

File: `conventions/rules/development/text-encoding.md`

- Read when implementing text-file reads or writes, choosing an encoding, or editing textual project files.
- Read when checking that an edit preserves accented and other non-ASCII characters.

### Unit test boundaries

File: `conventions/rules/development/unit-test-boundaries.md`

- Read when naming, adding, moving or discovering tests for the CLI, skills or repository scripts.
- Read when selecting test boundaries, injected adapters, or fixtures for filesystem, Git, npm, and archive behavior.
- Read when considering subprocess, installation, network, integration, or end-to-end coverage.

### Unix execution

File: `conventions/rules/development/unix-execution.md`

- Read when choosing commands, shell syntax, or process launchers for development, CI, or release tooling.
- Read when changing path handling, generated line endings, or assumptions about the host filesystem.
- Read when declaring platform support or changing native dependency selection, examples, or package contents.

### CLI surface

File: `conventions/rules/product/cli-surface.md`

- Read when adding or changing public CLI commands, flags, help, or version output.
- Read when deciding whether an agent operation belongs in the CLI or in a skill.
- Read when changing installation, project health diagnostics or explicit repairs.

### Managed installation

File: `conventions/rules/product/managed-installation.md`

- Read when changing which resources installation may replace and which authored inputs it must preserve.
- Read when creating or restoring default conventions from packaged templates.
- Read when recognizing an installation, recovering missing product skills, or replacing managed drift.
- Read when planning installation preflight, destination safety, or handling foreign and ambiguous collisions.

### Mechanical validation

File: `conventions/rules/product/mechanical-validation.md`

- Read when defining deterministic checks for schemas, ownership, paths, links, hashes, or executable examples.
- Read when parsing YAML or Markdown and deciding how active syntax differs from literal teaching data.
- Read when deciding which properties scripts can prove and which require semantic review.

### Operation application

File: `conventions/rules/product/operation-application.md`

- Read when implementing a preview, read-only check, or file-application plan.
- Read when retrying an operation after partial writes or another operational failure.
- Read when preserving unrelated edits while recomputing the remaining authorized changes.

### Operation checks

File: `conventions/rules/product/operation-checks.md`

- Read when assigning a check to a skill operation or defining when its failures block continuation.
- Read when classifying project health findings or setting command exit codes.
- Read when separating input validation, authorized input repair, and index-ownership checks.
- Read when deciding which operation may select, record, or invalidate convention review state.

### Resource discovery

File: `conventions/rules/product/resource-discovery.md`

- Read when locating another operation or identifying resource ownership and actual consumers.
- Read when resolving ambiguous locations or detecting aliases in unrelated skill trees.

### Resource links

File: `conventions/rules/product/resource-links.md`

- Read when writing skill or convention links, resource paths, or executable workflow examples.
- Read when moving bundled support or checking that every transitive reference remains portable and resolvable.
- Read when interpreting encoded paths, fragment and query delimiters, or directory targets.

### Skill distribution

File: `conventions/rules/skills/skill-distribution.md`

- Read when changing canonical skill templates, asset assembly, or the packaged executable and support inventory.
- Read before editing, replacing, or otherwise changing an installed managed skill copy.
- Read when installing or refreshing managed skill copies from the checkout CLI.
- Read when adding runtime prerequisites or checking that distributed skills run offline with their complete support.

### Skill frontmatter

File: `conventions/rules/skills/skill-frontmatter.md`

- Read when creating or changing a skill's name, activation description, license, or metadata.
- Read when validating skill identity against its directory or checking that metadata values are strings.

### Skill language

File: `conventions/rules/skills/skill-language.md`

- Read when writing, translating, or reviewing skill prose and examples for language consistency.
- Read when deciding whether a command, API name, or resource name must remain an exact technical literal.

### Skill responsibility

File: `conventions/rules/skills/skill-responsibility.md`

- Read when defining a skill's operation, activation description, or completion evidence.
- Read when deciding whether a proposed procedure belongs to that operation or introduces a separate outcome.

### Skill support

File: `conventions/rules/skills/skill-support.md`

- Read when writing skill procedures or choosing what belongs in the entrypoint and bundled support.
- Read before removing guidance, moving essential procedures, or changing instruction dependencies.
- Read when reviewing whether a non-obvious operational boundary has enough explanation and examples.
