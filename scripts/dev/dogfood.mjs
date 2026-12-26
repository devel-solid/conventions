import { readArgs } from '../utils/arguments.mjs';
import { run, reportFailure } from '../utils/run.mjs';

readArgs();
try {
  run('pnpm', ['dev:build']);
  run(process.execPath, [
    'dist/cli.js',
    'install',
    '--repo-root',
    process.cwd(),
  ]);
} catch (error) {
  reportFailure(error);
}
