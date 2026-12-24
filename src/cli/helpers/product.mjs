import { createHash } from 'node:crypto';
export const BINARY = 'conventions';
export const PACKAGE_NAME = '@devel-solid/conventions';
export const CONVENTION_ROOT = 'conventions/rules';
export const DEFAULT_CONVENTION_ROOT = CONVENTION_ROOT + '/conventions';
export const DEFAULT_CONVENTIONS = {
  'conventions-cli': 'conventions-cli.md',
  'conventions-usage': 'conventions-usage.md',
};
export const RUNTIME = 'scripts/lib/index.mjs';
export const NOTICES = 'scripts/THIRD-PARTY-NOTICES.txt';
export const DISTRIBUTED_SUPPORT = {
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
export const PRODUCT_SKILLS = Object.keys(DISTRIBUTED_SUPPORT);
export const TEST_PATH =
  /(?:^|\/)(?:tests?|__tests__|fixtures?)\/|\.(?:test|spec)\.[cm]?js$/iu;

export function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}
