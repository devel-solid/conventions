---
trigger:
  - Read when writing skill procedures or choosing what belongs in the entrypoint and bundled support.
  - Read before removing guidance, moving essential procedures, or changing instruction dependencies.
  - Read when reviewing whether a non-obvious operational boundary has enough explanation and examples.
---

# Skill support

- Include necessary inputs, decisions, procedures, non-obvious constraints, and completion criteria. Prefer short common-path guidance and directly linked own support with an explicit consultation condition. Avoid generic tutorials, duplicated catalogs, deep reference chains, and session history.

- Before removing content, identify consumers and retain operational guarantees. Semantic review must distinguish declarative conventions from procedures that belong in a separately scoped skill.

- Keep all required guidance for a skill's own operation in its entrypoint or bundled support. Another skill can own a distinct operation; conventions cannot supply a missing procedure. Reading project instructions, configuration, templates, package metadata, source code, or the convention being edited as work inputs remains valid and does not make them instruction dependencies. Shared processing code can live in Build when the complete installation verifies and supplies it offline. Ordinary tools and libraries retain their existing prerequisites.

For example, the ordinary refactoring path explains how to diagnose independent decisions in SKILL.md. A complete case comparing a split with a rule-and-exception pair belongs in bundled support, linked where that distinction matters. Moving all essential decisions to an unshipped document leaves the skill incomplete. Show before/after behavior and explain the rejected alternative whenever a non-obvious boundary could be misapplied; short prose alone does not teach that distinction.
