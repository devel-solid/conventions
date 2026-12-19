export const BINARY = 'conventions';
export const PACKAGE_NAME = '@devel-solid/conventions';
export const CONVENTION_ROOT = '.conventions';
export const BUILD_SKILL = 'conventions-build';
export const RUNTIME = 'scripts/lib/index.mjs';
export const NOTICES = 'scripts/THIRD-PARTY-NOTICES.txt';
export const PRODUCT_SUPPORT = {
  'conventions-write': ['references/writing-examples.md'],
  [BUILD_SKILL]: ['scripts/build-agents.mjs', RUNTIME],
  'conventions-optimize': [
    'scripts/review-conventions.mjs',
    'references/refactoring-examples.md',
  ],
};

export const PRODUCT_SKILLS = Object.keys(PRODUCT_SUPPORT);

export const DISTRIBUTED_SUPPORT = {
  ...PRODUCT_SUPPORT,
  [BUILD_SKILL]: [...PRODUCT_SUPPORT[BUILD_SKILL], NOTICES],
};
