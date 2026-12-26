import { CommanderError } from 'commander';
import { createProgram } from './utils/commands.mjs';

const program = createProgram();
const args = process.argv.slice(2);
try {
  // Commander normally accepts help anywhere, even after an invalid selector.
  let command = program;
  for (const [index, value] of args.entries()) {
    if (value === '--') break;
    if (value === '--help' && (index !== args.length - 1 || !command))
      (command ?? program).error('error: expected --help after a command path');
    command = command?.commands.find((child) => child.name() === value);
  }
  if (command?.commands.length) command.error('error: missing command');
  await program.parseAsync(args, { from: 'user' });
} catch (error) {
  if (error instanceof CommanderError) {
    process.exitCode = error.exitCode === 0 ? 0 : 2;
  } else if (
    Number.isInteger(error?.status) &&
    error.status > 0 &&
    error.status < 256
  ) {
    console.error(error.message);
    process.exitCode = error.status;
  } else throw error;
}
