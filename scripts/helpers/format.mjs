import { CONVENTION_ROOT } from '../../src/cli/helpers/product.mjs';
import { localSkills } from './catalog.mjs';
import { run } from './run.mjs';

export function format(flag) {
  run('prettier', [
    flag,
    'src',
    'scripts',
    'package.json',
    'pnpm-workspace.yaml',
    CONVENTION_ROOT,
    'README.md',
    'docs/**/*.md',
    '.github',
    ...localSkills(),
  ]);
}
