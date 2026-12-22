import { disk, walk } from '../../../src/helpers/io.mjs';
import { PRODUCT_SKILLS } from '../../../src/helpers/product.mjs';
import { run } from '../../helpers/run.mjs';

if (disk.info('tests')) throw new Error('Misplaced test directory: tests');
const suites = [
  'src/tests/cli/',
  'src/tests/commands/',
  'src/tests/helpers/',
  ...PRODUCT_SKILLS.map((name) => 'src/tests/skills/' + name + '/'),
  'scripts/tests/commands/',
  'scripts/tests/helpers/',
];
const tests = ['src/tests', 'scripts/tests']
  .flatMap((root) => walk(disk, process.cwd(), root))
  .filter((file) => file.endsWith('.test.mjs'));
for (const file of tests)
  if (!suites.some((root) => file.startsWith(root)))
    throw new Error('Misplaced test file: ' + file);
for (const root of suites)
  if (!tests.some((file) => file.startsWith(root)))
    throw new Error('No tests in ' + root);
run(process.execPath, ['--test', ...tests.sort()]);
