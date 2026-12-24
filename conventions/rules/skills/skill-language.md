---
trigger:
  - Read when writing, translating, or reviewing skill prose and examples for language consistency.
  - Read when deciding whether a command, API name, or resource name must remain an exact technical literal.
reviewedHash: '16763dd51a8b7132d85ba32872ab625f42de15edb4e60ef07d836751e4222a76'
---

# Skill language

Keep each skill's prose and examples in one language. Preserve exact technical literals, including command flags, API names, and resource names; those literals do not make the surrounding prose multilingual.

For example, when translating a skill into Portuguese, an inadequate result keeps "Validate the source" in the entrypoint and "Valide a origem" in its example explanation. A consistent result uses "Valide a origem" in both, while retaining `--repo-root`, `recordReview`, and `SKILL.md` exactly. Translating those literals to `--raiz-do-repositorio`, `registrarRevisao`, or `HABILIDADE.md` would change the interfaces or resource being referenced, not merely the prose. The same distinction applies when the chosen language is English or another language.
