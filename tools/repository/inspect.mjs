import { distribution } from '../../src/utils/assembly.mjs';
import { validate } from '../../src/utils/candidate.mjs';

export async function run(archive) {
  if (!archive) throw new Error('Supply one CLI archive path.');
  const { candidate } = validate('.');
  const canonical = await distribution(candidate);
  console.log(JSON.stringify(validate('.', { archive, canonical })));
}
