import { createDisk, walk } from '@devel-solid/conventions-utils';
import { readSources } from '../utils/assemble.mjs';

const root = process.cwd();
const io = createDisk();
const { skills } = readSources(root, io);
for (const name of Object.keys(skills)) {
  const tests = walk(io, root, 'tests/skills/' + name);
  if (!tests.some((file) => file.endsWith('.test.mjs')))
    throw new Error('Missing test suite for ' + name);
}
