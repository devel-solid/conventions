import { distribution, writeDistribution } from '../utils/assembly.mjs';
import { validate } from '../utils/candidate.mjs';

const { root, candidate } = validate('.');
writeDistribution(root, await distribution(candidate));
