import { report } from '../../helpers/publisher.mjs';
import { outcome } from '../../helpers/outcome.mjs';
import { updateHost } from '../../helpers/host-cli.mjs';

await report(async (args, io) => {
  const result = await outcome(args, io);
  result.host = updateHost(result.version, io.host);
  return result;
});
