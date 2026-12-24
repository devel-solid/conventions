import { disk, walk } from '../../../src/cli/helpers/io.mjs';
import { PRODUCT_SKILLS } from '../../../src/cli/helpers/product.mjs';
import { run } from '../../helpers/run.mjs';

if (disk.info('tests')) throw new Error('Misplaced test directory: tests');
const suites = [
  'src/tests/cli/cli.test.mjs',
  'src/tests/cli/commands/',
  'src/tests/cli/helpers/',
  ...PRODUCT_SKILLS.map((name) => 'src/tests/skills/' + name + '/'),
  'scripts/tests/run.test.mjs',
  'scripts/tests/commands/',
  'scripts/tests/helpers/',
];
const tests = ['src/tests', 'scripts/tests']
  .flatMap((root) => walk(disk, process.cwd(), root))
  .filter((file) => file.endsWith('.test.mjs'));
const missing = new Set(suites);
for (const file of tests) {
  const suite = suites.find((path) =>
    path.endsWith('/') ? file.startsWith(path) : file === path,
  );
  if (!suite) throw new Error('Misplaced test file: ' + file);
  missing.delete(suite);
}
if (missing.size) throw new Error('No tests in ' + [...missing].join(', '));
run(process.execPath, ['--test', ...tests.sort()]);
