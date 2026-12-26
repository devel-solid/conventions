import { readArgs } from '../utils/arguments.mjs';
import { distribution } from '../../src/utils/assembly.mjs';
import { validate } from '../../src/utils/candidate.mjs';

const {
  positionals: [archive],
} = readArgs(1);
const { candidate } = validate('.');
const canonical = await distribution(candidate);
console.log(JSON.stringify(validate('.', { archive, canonical })));
