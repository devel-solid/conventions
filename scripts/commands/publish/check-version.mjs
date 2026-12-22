import { report } from '../../helpers/publisher.mjs';
import { checkVersion } from '../../helpers/release.mjs';
await report((args, { git }) => checkVersion(args, git));
