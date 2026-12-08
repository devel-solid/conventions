---
trigger:
  - Read before selecting or updating a declared runtime, technology, or direct dependency.
  - Read when researching maintenance lines, LTS status, stable fixes, or applicable security advisories.
  - Read when evaluating a security exception, unavailable eligible versions, or compatibility with consumers.
  - Read when deciding whether a dependency is in selection scope or where selected versions must be recorded.
reviewedHash: 'fbbaeb7e612232881b39e3dc01bb1b94f959b2600b83c0d7aa2eef6f110ffacc'
reviewPolicyVersion: '1'
---

# Technology version selection

When adopting or updating packages, language runtimes, or other technologies, choose in two stages: first the maintenance line, then the applicable stable version within it. Use the maintainer's published line boundaries; do not assume every major version has a single support cycle. This policy governs adopted technologies, not the CLI's own release numbering.

## Selection scope

Limit the research and version-selection list to technologies and direct dependencies explicitly declared in the project's manifests or runtime configuration, including development dependencies and workspace manifests. Dependencies brought in only by another dependency are transitive and do not enter this list; their presence in a lockfile or audit output does not make them direct dependencies. This policy does not authorize declaring a transitive dependency directly or adding overrides or resolutions to control its version.

For example, if the project declares package A and A depends on B, evaluate A; do not add B as a separate candidate. If a security advisory about B affects A, evaluate a corrected release of A and report any remaining blocker. Adding B or forcing its version would expand the scope. If the project also declares B directly, evaluate B as a direct dependency.

Before choosing a line or version, whoever makes the selection must proactively research current published security advisories and vulnerability databases for the technology and candidate versions. This research is required for every selection, without waiting for the user to report a vulnerability or request a security check. Verify affected version ranges, applicability to the project, and available fixes before accepting a candidate.

## Line eligibility

Among lines compatible with the project and still maintained, select the newest that has completed twelve months since its first stable release, subject to the security exception below. Its remaining support must also cover the intended period of use; a line nearing the end of maintenance does not qualify merely because it is old.

If the vendor maintains LTS lines, select among them. For technologies without that classification, use stable lines with the same age, compatibility, and maintenance criteria. Exclude prereleases such as beta, RC, and nightly, and lines whose support has ended.

Count the twelve months from the line's first stable release. Entering LTS or receiving a fix does not restart that clock. There is no requirement to step back another line beyond the newest LTS line that already qualifies.

Consider this fictional evaluation on **August 15, 2030**. All lines below are already LTS, work with the project, and have sufficient maintenance and remaining support:

| Candidate line | First stable release | Status on the evaluation date                                              |
| -------------- | -------------------- | -------------------------------------------------------------------------- |
| A              | April 1, 2028        | Qualifies, but a newer option also meets the criteria.                     |
| B              | August 15, 2029      | Has just completed twelve months: choose this line among these candidates. |
| C              | August 16, 2029      | Is still one day short: being newer does not make it eligible today.       |

Even if B entered LTS only in April 2030, choose B. Waiting until April 2031 would count from the wrong event. These dates and lines illustrate the decision; they are not recommendations for real products.

## Updates within the line

Within the selected line, apply the latest compatible and relevant stable fixes after reading their release notes. Do not apply the line's twelve-month waiting period to each fix.

In the example, a fix for B released yesterday can be adopted today; it does not make the line new again. Do not delay a security fix because of that waiting period. Check how the maintainer distributes fixes: a fix is not necessarily identified only by the last number in a version.

## Security exception

Security takes precedence over the twelve-month maturity period when a published security advisory confirms that a version under consideration or already adopted is affected by a vulnerability applicable to the project. Do not select or retain that affected version merely because its line meets the age requirement.

Use a compatible stable fix within the selected line when available. If no line meeting the maturity requirement provides a compatible fix, select a maintained, compatible stable line containing the fix even if it has not completed twelve months. This exception waives the maturity period only; the other eligibility requirements, including LTS where required, still apply.

Record the advisory, its affected versions, its applicability to the project, the version containing the fix, and why the maturity exception is needed. A newer release alone or an unverified suspicion does not establish this exception.

For example, in a fictional evaluation, the user requests a technology update without mentioning security. During the required research, the agent finds a maintainer's security advisory confirming that every available stable version of B is affected by a vulnerability applicable to the project. C is a compatible, maintained LTS line with sufficient remaining support, is only eight months old, and contains the fix. If no mature eligible line offers a compatible fix, choose C now. Selecting B without researching advisories because the user reported no vulnerability would skip a required selection criterion; keeping B for another four months would prioritize maturity over a confirmed security issue. If B instead receives a compatible stable fix, apply that fix within B; the vulnerability does not require migrating to C.

## Evidence and unavailable candidates

Base the decision on official publications about releases, LTS classification, maintenance, end of support, and compatibility requirements. If any of that information cannot be verified, state the gap rather than treating an estimated date as a satisfied criterion.

If vulnerability research cannot be completed, report that evidence gap; the absence of a user warning does not establish that a candidate has no known applicable vulnerabilities.

If no line meets the criteria, identify the impediment. Any exception to the stability period must be explained and grounded in those sources; it does not waive specific requirements such as LTS for Node.js. If no eligible stable version addresses a confirmed applicable vulnerability, report the unresolved security blocker rather than presenting an affected version as acceptable or silently selecting an incompatible or abandoned line.

Reevaluate the selection during authorized updates when support, security, or dependency requirements change. Before migrating, check compatibility with consumers. Record the versions actually selected in the responsible manifests and configuration files; instructions must not maintain another inventory of those versions in tables, lists, or prose.
