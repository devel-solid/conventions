import { readdirSync } from 'node:fs';
import { run } from '../../helpers/run.mjs';

run('tsc', []);
const tests = [
  'tests/unit',
  'scripts/tests/commands',
  'scripts/tests/helpers',
].flatMap((root) => {
  const files = readdirSync(root, { recursive: true }).filter((file) =>
    file.endsWith('.test.mjs'),
  );
  if (!files.length) throw new Error('No tests in ' + root);
  return files.map((file) => root + '/' + file);
});
run(process.execPath, ['--test', ...tests.sort()]);
