import { run } from '../../helpers/run.mjs';

run('pnpm', ['run', 'dev:build']);
run(process.execPath, ['dist/cli.js', 'install', '--repo-root', '.']);
run(process.execPath, [
  '.agents/skills/conventions-build/scripts/build-agents.mjs',
  'sync',
  '--repo-root',
  '.',
]);
