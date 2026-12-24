import { report } from '../../utils/publisher.mjs';
import { outcome } from '../../utils/outcome.mjs';

export function run(args) {
  return report(args, outcome);
}
