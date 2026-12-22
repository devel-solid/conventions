import { run } from './run.mjs';

export function format(flag) {
  run('prettier', [
    flag,
    'src',
    'skills',
    'scripts',
    'tests/unit',
    'package.json',
    'pnpm-workspace.yaml',
    'tsconfig.json',
    '.conventions',
    'README.md',
    'docs/**/*.md',
    '.github',
    '.agents/skills/conventions-publish',
  ]);
}
