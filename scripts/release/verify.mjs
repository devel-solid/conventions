import { readArgs } from '../utils/arguments.mjs';
import { report } from '../utils/publisher.mjs';
import { outcome } from '../utils/outcome.mjs';

const {
  positionals: [number, base, head, target],
} = readArgs(4);
await report(outcome, { number, base, head, target });
