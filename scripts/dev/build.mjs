import { readArgs } from '../utils/arguments.mjs';
import { distribution, writeDistribution } from '../../src/utils/assembly.mjs';
import { validate } from '../../src/utils/candidate.mjs';

readArgs();
const { root, candidate } = validate('.');
writeDistribution(root, await distribution(candidate));
