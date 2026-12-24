import { report } from '../../utils/publisher.mjs';
import { outcome } from '../../utils/outcome.mjs';
import { updateHost } from '../../utils/host-cli.mjs';

async function host(args, io) {
  const result = await outcome(args, io);
  result.host = updateHost(result.version, io.host);
  return result;
}

export function run(args) {
  return report(args, host);
}
