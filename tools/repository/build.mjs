import { distribution, writeDistribution } from '../../src/utils/assembly.mjs';
import { validate } from '../../src/utils/candidate.mjs';

export async function run() {
  const { root, candidate } = validate('.');
  writeDistribution(root, await distribution(candidate));
}
