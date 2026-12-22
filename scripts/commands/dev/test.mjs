import { disk, walk } from '../../../src/io.mjs';
import { PRODUCT_SKILLS } from '../../../src/product.mjs';
import { run } from '../../helpers/run.mjs';

const skills = PRODUCT_SKILLS.map((name) => 'skills/' + name);
for (const path of ['tests', ...skills.map((skill) => skill + '/tests')])
  if (disk.info(path)) throw new Error('Misplaced test directory: ' + path);
const tests = [
  'src/tests/cli',
  'src/tests/engine',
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
