#!/usr/bin/env node
import { report } from '../../utils/publisher.mjs';
import { outcome } from '../../utils/outcome.mjs';
import { updateHost } from '../../utils/host-cli.mjs';

await report(async (args, io) => {
  const result = await outcome(args, io);
  result.host = updateHost(result.version, io.host);
  return result;
});
