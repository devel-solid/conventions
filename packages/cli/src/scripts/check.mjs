import { assembleResources } from '../utils/assembly.mjs';
import { validate } from '../utils/candidate.mjs';
import { checkResources } from '../utils/check-resources.mjs';

const { candidate } = validate('.');
const resources = await assembleResources(candidate);
process.exitCode = await checkResources(process.env.INIT_CWD, resources);
