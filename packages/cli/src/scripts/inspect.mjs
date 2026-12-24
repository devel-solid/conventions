import { distribution } from '../utils/assembly.mjs';
import { validate } from '../utils/candidate.mjs';

const archive = process.argv[2];
if (!archive || process.argv.length !== 3)
  throw new Error('Supply one CLI archive path.');
const { candidate } = validate('.');
const canonical = await distribution(candidate);
console.log(JSON.stringify(validate('.', { archive, canonical })));
