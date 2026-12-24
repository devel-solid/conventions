export const RUNTIME = 'scripts/lib/index.mjs';
export const NOTICES = 'scripts/THIRD-PARTY-NOTICES.txt';

export function getSkillSupport() {
  return {
    'conventions-write': [
      RUNTIME,
      NOTICES,
      'scripts/validate.mjs',
      'references/writing-examples.md',
    ],
    'conventions-build': [RUNTIME, NOTICES, 'scripts/build-agents.mjs'],
    'conventions-optimize': [
      RUNTIME,
      NOTICES,
      'scripts/validate.mjs',
      'scripts/review-conventions.mjs',
      'references/refactoring-examples.md',
      'references/review-filter-examples.md',
    ],
  };
}

export function getProductSkills() {
  return Object.keys(getSkillSupport());
}
