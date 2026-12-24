import { createHash } from 'node:crypto';
export const BINARY = 'conventions';
export const PACKAGE_NAME = '@devel-solid/conventions';
export const CONVENTION_ROOT = 'conventions/rules';
const TEST_PATH =
  /(?:^|\/)(?:tests?|__tests__|fixtures?)\/|\.(?:test|spec)\.[cm]?js$/iu;

export function isTestPath(path) {
  return TEST_PATH.test(path);
}

export function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}
