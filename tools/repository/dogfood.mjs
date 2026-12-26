import { run as build } from './build.mjs';
import { run as execute } from '../utils/run.mjs';

export async function run() {
  await build();
  execute(process.execPath, [
    'dist/cli.js',
    'install',
    '--repo-root',
    process.cwd(),
  ]);
}
