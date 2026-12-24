#!/usr/bin/env node
import { commandGroups, commandNames, findCommand } from './utils/commands.mjs';

const usage = 'Usage: tooling <group> <operation> [arguments...]';
const [group, operation, ...args] = process.argv.slice(2);
const load = findCommand(group, operation);

if (group === '--help' && operation === undefined) {
  console.log(usage);
  console.log('Groups:', commandGroups().join(', '));
  console.log('List operations with tooling <group> --help');
} else if (
  operation === '--help' &&
  !args.length &&
  commandGroups().includes(group)
) {
  console.log('Usage: tooling ' + group + ' <operation> [arguments...]');
  console.log('Operations:', commandNames(group).join(', '));
} else if (load) {
  const { run } = await load();
  await run(args);
} else {
  console.error('Missing or unknown tooling command.', usage);
  process.exitCode = 2;
}
