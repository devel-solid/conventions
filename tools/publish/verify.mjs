import { report } from '../utils/publisher.mjs';
import { outcome } from '../utils/outcome.mjs';

export function run(number, base, head, target) {
  return report(outcome, { number, base, head, target });
}
