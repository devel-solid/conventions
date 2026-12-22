import { localSkills } from './catalog.mjs';
import { run } from './run.mjs';

export function format(flag) {
  run('prettier', [
    flag,
    'src',
    'skills',
    'scripts',
    'package.json',
    'pnpm-workspace.yaml',
    '.conventions',
    'README.md',
    'docs/**/*.md',
    '.github',
    ...localSkills(),
  ]);
}
