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

### Caller data isolation

File: `conventions/rules/architecture/caller-data-isolation.md`

- Read when checking for state shared between callers.
- Read when setting up fixtures, sharing factories or testing isolation between callers.

### Current contract only

File: `conventions/rules/architecture/current-contract-only.md`

- Read before changing an interface, input format, resource identity or workspace layout.
- Read when considering backward compatibility, migration support or cleanup of retired resources.
- Read when reviewing callers, tests, documentation or examples after a contract change.

### Import safety

File: `conventions/rules/architecture/import-safety.md`

- Read when checking import safety in utilities, declared library entry points and reusable fixtures.
- Read when moving initialization between an entry point and an imported module.
- Read when testing import behavior.

### Product boundaries

File: `conventions/rules/architecture/product-boundaries.md`

- Read when assigning behavior to the CLI, skills, default conventions or shared utilities.
- Read when designing package exports or reviewing cross-package imports and production consumers.
- Read when choosing between private command or script logic, a package-local utility and a shared package export.

### Published package

File: `conventions/rules/architecture/published-package.md`

- Read when defining the public package identity or selecting CLI assembly dependencies.
- Read when deciding which package and resources clients install.

### Repository command invocation

File: `conventions/rules/architecture/repository-command-invocation.md`

- Read when calling repository operations from the root, local skills, hooks, workflows or composite actions.
- Read when deciding whether a command must run before dependencies are installed.
- Read when forwarding command arguments, streams or exit status.

### Tooling commands

File: `conventions/rules/architecture/tooling-commands.md`

- Read when exposing, naming or verifying tooling subcommands.
- Read when initializing a command or resolving paths relative to the invoking checkout.

### Utility exports

File: `conventions/rules/architecture/utility-exports.md`

- Read when choosing utility imports, exports, aliases or re-exports.

### Workspace dependencies

File: `conventions/rules/architecture/workspace-dependencies.md`

- Read when declaring package dependencies or pinning Node.js, pnpm or external versions.

### Workspace identity

File: `conventions/rules/architecture/workspace-identity.md`

- Read when defining a workspace package or choosing its implementation language.
- Read when choosing entry points or directories for libraries, utilities, maintenance scripts and commands.
- Read when exposing test support through a package subpath or importing it from another package.

### Workspace tasks

File: `conventions/rules/architecture/workspace-tasks.md`

- Read when choosing between a package maintenance task and a command offered to callers.
- Read when checking which packages provide a recursive task.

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
- Read before validating conventions or checking the freshness of AGENTS.md.
- Read before synchronizing the AGENTS.md index after convention edits.

### Index synchronization

File: `conventions/rules/conventions/index-synchronization.md`

- Read when deciding how to assess ownership and freshness during installation, diagnosis or synchronization.
- Read when validating conventions or planning index synchronization beside handwritten root instructions.

### Review fingerprint

File: `conventions/rules/conventions/review-fingerprint.md`

- Read when changing review hash inputs, review criteria, or the policy version.

### Review receipts

File: `conventions/rules/conventions/review-receipts.md`

- Read when deciding which operation may select, record or invalidate convention reviews.
- Read when selecting conventions for refactoring review or deciding whether a receipt permits skipping one.
- Read before recording a completed review or handling stale content and policy expectations.
- Read when reopening a reviewed convention or invalidating a receipt for an unresolved review.

### Commit branch

File: `conventions/rules/delivery/commit-branch.md`

- Read before choosing or creating a branch for a change.
- Read before creating or amending a commit, even for local work.

### Commit scope

File: `conventions/rules/delivery/commit-scope.md`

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

### Publication workflow evidence

File: `conventions/rules/delivery/publication-workflow-evidence.md`

- Read when changing workflow job or step names or checking evidence from past publication attempts.

### Release verification

File: `conventions/rules/delivery/release-verification.md`

- Read before selecting a release identity or verifying the base, tag and npm archive.
- Read when comparing the public package across revisions or selecting a workspace artifact for publication.
- Read when recovering the original identity and archive of an incomplete release.

### Versioning

File: `conventions/rules/delivery/versioning.md`

- Read when assessing the release impact of a completed contract or resource-inventory change.
- Read when choosing the CLI package version or deciding whether to promote a beta to production.
- Read when deciding which workspace packages need a version change.

### Checkout preparation

File: `conventions/rules/development/checkout-preparation.md`

- Read before preparing a fresh checkout or reinstalling workspace dependencies.
- Read when changing the frozen install, pinned tool checks or native Git hook setup.
- Read when deciding which operations can run with absent or stale dependencies.

### Checkout verification

File: `conventions/rules/development/checkout-verification.md`

- Read when changing behavior or choosing a package test or dependent test selection.
- Read before reporting local changes ready for delivery.
- Read when changing root checks, pre-push verification or CI validation.
- Read when rebuilding resources, refreshing managed skills or checking convention and index freshness.

### External contributions

File: `conventions/rules/development/external-contributions.md`

- Read when writing or reviewing READMEs, package descriptions or public project documentation.
- Read before adding repository templates, community files or workflows for external submissions.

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

### Test suite ownership

File: `conventions/rules/development/test-suite-ownership.md`

- Read when naming or moving tests and fixtures within a workspace package.
- Read when assigning cases to their owning suites or removing duplicate coverage.
- Read when checking test coverage for individual product skills.

### Text encoding

File: `conventions/rules/development/text-encoding.md`

- Read when implementing text-file reads or writes, choosing an encoding, or editing textual project files.
- Read when checking that an edit preserves accented and other non-ASCII characters.

### Unit test boundaries

File: `conventions/rules/development/unit-test-boundaries.md`

- Read when discovering or running a package's unit tests.
- Read when selecting test boundaries, injected adapters or fixtures for filesystem, Git, npm and archive behavior.
- Read when considering subprocess, installation, network, integration or end-to-end coverage.

### Unix execution

File: `conventions/rules/development/unix-execution.md`

- Read when choosing commands, shell syntax, or process launchers for development, CI, or release tooling.
- Read when changing path handling, generated line endings, or assumptions about the host filesystem.
- Read when declaring platform support or changing native dependency selection, examples, or package contents.

### CLI surface

File: `conventions/rules/product/cli-surface.md`

- Read when adding or changing public CLI commands, flags, help, or version output.
- Read when deciding whether an agent operation belongs in the CLI or in a skill.
- Read when changing the scope of installation, diagnosis or explicit repairs.

### Executable examples

File: `conventions/rules/product/executable-examples.md`

- Read when writing or validating executable examples in skills or conventions.
- Read when distinguishing literal examples from active commands.

### Installation preflight

File: `conventions/rules/product/installation-preflight.md`

- Read when planning installation preflight, destination safety, or handling foreign and ambiguous collisions.
- Read when handling links in bundled resources or project destinations, including previews.

### Managed installation

File: `conventions/rules/product/managed-installation.md`

- Read when changing which resources installation may replace and which authored inputs it must preserve.
- Read when creating or restoring default conventions from packaged templates.
- Read when recognizing an installation, recovering missing or incomplete product skills, or replacing managed drift.
- Read when retiring a managed skill during an upgrade.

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
- Read when separating input validation, authorized input repair, and index-ownership checks.
- Read when coordinating validation and a single final index sync after multiple authors finish.

### Project health

File: `conventions/rules/product/project-health.md`

- Read when changing the health assessment shared by install and doctor.
- Read when classifying project health findings or setting command exit codes.

### Resource discovery

File: `conventions/rules/product/resource-discovery.md`

- Read when locating another operation or identifying resource ownership and actual consumers.
- Read when resolving ambiguous locations or detecting aliases in unrelated skill trees.

### Resource links

File: `conventions/rules/product/resource-links.md`

- Read when writing skill or convention links or resource paths.
- Read when moving bundled support or checking that every transitive reference remains portable and resolvable.
- Read when interpreting encoded paths, fragment and query delimiters, or directory targets.

### Managed skill copies

File: `conventions/rules/skills/managed-skill-copies.md`

- Read before editing, replacing, or otherwise changing an installed managed skill copy.
- Read when installing or refreshing managed skill copies from the checkout CLI.

### Skill distribution

File: `conventions/rules/skills/skill-distribution.md`

- Read when changing the skills package, its assembly interface or the CLI's bundled skill inventory.
- Read when verifying shared bundle options, production inputs and external imports in emitted files.
- Read when locating canonical skill sources or deciding which files belong in a skill tree.
- Read when adding runtime prerequisites or checking that distributed skills run offline with their complete support.
- Read before loading a skill runtime or diagnosing missing or mismatched support.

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
