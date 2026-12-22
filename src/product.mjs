export const BINARY = 'conventions';
export const PACKAGE_NAME = '@devel-solid/conventions';
export const CONVENTION_ROOT = '.conventions';
export const BUILD_SKILL = 'conventions-build';
export const RUNTIME = 'scripts/lib/index.mjs';
export const NOTICES = 'scripts/THIRD-PARTY-NOTICES.txt';
export const PRODUCT_SUPPORT = {
  'conventions-write': [
    RUNTIME,
    'scripts/validate.mjs',
    'references/writing-examples.md',
    'scripts/tests/examples.test.mjs',
  ],
  [BUILD_SKILL]: [
    RUNTIME,
    'scripts/build-agents.mjs',
    'scripts/tests/build-agents.test.mjs',
  ],
  'conventions-optimize': [
    RUNTIME,
    'scripts/validate.mjs',
    'scripts/review-conventions.mjs',
    'references/refactoring-examples.md',
    'references/review-filter-examples.md',
    'scripts/tests/examples.test.mjs',
    'scripts/tests/review-filter.test.mjs',
    'scripts/tests/memory.mjs',
  ],
};
export const PRODUCT_SKILLS = Object.keys(PRODUCT_SUPPORT);
export const DISTRIBUTED_SUPPORT = Object.fromEntries(
  PRODUCT_SKILLS.map((id) => [id, [...PRODUCT_SUPPORT[id], NOTICES]]),
);
