import { disk, inspect, walk } from '../../../src/helpers/io.mjs';
import { PRODUCT_SKILLS } from '../../../src/helpers/product.mjs';
import { run } from '../../helpers/run.mjs';

const skills = PRODUCT_SKILLS.map((name) => 'skills/' + name);
const product = ['cli', 'commands', 'helpers'].map(
  (name) => 'src/tests/' + name,
);
const groups = inspect(disk, process.cwd(), 'src/tests', 'directory')
  ? disk.names('src/tests').map((name) => 'src/tests/' + name)
  : [];
for (const path of [
  'tests',
  ...groups.filter((path) => !product.includes(path)),
  ...skills.map((skill) => skill + '/tests'),
])
  if (disk.info(path)) throw new Error('Misplaced test directory: ' + path);
const tests = [
  ...product,
  'scripts/tests/commands',
  'scripts/tests/helpers',
  ...skills.map((skill) => skill + '/scripts/tests'),
].flatMap((root) => {
  const files = walk(disk, process.cwd(), root).filter((file) =>
    file.endsWith('.test.mjs'),
  );
  if (!files.length) throw new Error('No tests in ' + root);
  return files;
});
run(process.execPath, ['--test', ...tests.sort()]);
