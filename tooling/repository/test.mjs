import { run as execute } from '../utils/run.mjs';

export function run() {
  execute(process.execPath, ['--test', 'tests/**/*.test.mjs']);
}
