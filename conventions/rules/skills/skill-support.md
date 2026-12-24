---
trigger:
  - Read when writing skill procedures or choosing what belongs in the entrypoint and bundled support.
  - Read before removing guidance, moving essential procedures, or changing instruction dependencies.
  - Read when reviewing whether a non-obvious operational boundary has enough explanation and examples.
reviewedHash: '4c6a70a335753ea9fab69c851e9d00d4418354655f1c98315c95436a93951a15'
---

# Skill support

- Include necessary inputs, decisions, procedures, non-obvious constraints, and completion criteria. Prefer short common-path guidance and directly linked own support with an explicit consultation condition. Avoid generic tutorials, duplicated catalogs, deep reference chains, and session history.

- Before removing content, identify consumers and retain operational guarantees. Semantic review must distinguish declarative conventions from procedures that belong in a separately scoped skill.

- Keep all guidance and support for a skill's own operation inside it. Project instructions, configuration, templates, package metadata, source code and conventions may supply work inputs. They cannot supply a missing procedure. Another skill may own a separate operation. For example, Optimize can delegate drafting to Write, but both skills must support offline validation and index synchronization independently. After all authorized edits, the coordinator uses its own support to synchronize once unless explicitly excluded.

For example, the ordinary refactoring path explains how to diagnose independent decisions in SKILL.md. A complete case comparing a split with a rule-and-exception pair belongs in bundled support, linked where that distinction matters. Moving all essential decisions to an unshipped document leaves the skill incomplete. Show before/after behavior and explain the rejected alternative whenever a non-obvious boundary could be misapplied; short prose alone does not teach that distinction.
