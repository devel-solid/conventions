import { run as execute } from '../utils/run.mjs';

export function run({ check }) {
  execute('prettier', [check ? '--check' : '--write', '.']);
}
