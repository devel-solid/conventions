---
trigger:
  - Read before selecting or updating a declared runtime, technology, or direct dependency.
  - Read when researching maintenance lines, LTS status, stable fixes, or applicable security advisories.
  - Read when evaluating a security exception, unavailable eligible versions, or compatibility with consumers.
  - Read when deciding whether a dependency is in selection scope or where selected versions must be recorded.
reviewedHash: 'd0c935e6fc103c7a3373d7cccaea7e8292747c498d312eeb086dc8b36b0ea11e'
---

# Technology version selection

Choose a maintenance line, then a stable version within it. Limit research and selection to technologies and direct dependencies declared in project or workspace manifests or runtime configuration. Include development dependencies. Exclude the CLI's own release number.

If declared package A depends on B, evaluate B separately only when directly declared. Lockfiles and audits do not expand scope. For an advisory affecting A through B, seek a corrected release of A and report any remaining blocker. Adding B or forcing its version through overrides or resolutions falls outside this policy.

## Evidence

Before every selection, even without a security request, check current published advisories and vulnerability databases for the technology and candidate versions. Verify affected ranges, applicability to the project and available fixes.

Use official sources for release dates, maintenance line boundaries, LTS status, support periods and compatibility. One major version can span several support cycles. Report missing evidence, including incomplete vulnerability research. Estimates cannot establish eligibility.

## Line and fixes

Choose the newest compatible, maintained line with at least twelve months since its first stable release and enough support remaining for the intended use. Require LTS wherever offered, including Node.js. Otherwise use stable lines. Exclude prereleases and retired lines.

On August 15, 2030, compare three otherwise eligible LTS lines by first stable release. A (April 1, 2028) qualifies. Choose B (August 15, 2029), the newest to complete twelve months, even though it entered LTS in April 2030. C (August 16, 2029) falls one day short.

Read release notes and apply the latest relevant, compatible stable fixes within the line. Check the maintainer's numbering scheme since fixes can change any version component. Yesterday's security fix for B qualifies today. Fixes never restart the waiting period.

## Security exception

Never select or retain an affected version when a published advisory confirms a vulnerability applicable to the project. Use a compatible stable fix on the selected line when available. If no eligible mature line offers one, select a line with the fix, waiving only the age requirement. Record the advisory, affected versions, project exposure, fixed version and evidence justifying the exception. Suspicion or a newer release alone cannot justify it.

For example, if an applicable advisory covers every stable release on the chosen line and no mature line qualifies, move now to an otherwise eligible eight-month-old LTS line with the fix. A compatible stable fix on the chosen line would avoid migration.

## Decision

If no line qualifies, explain why and report any unresolved security blocker. During authorized updates, reevaluate the selection when support, security or dependency requirements change. Check consumer compatibility before migrating. Record selected versions in the responsible manifests and configuration files. Keep version inventories out of instructions.
