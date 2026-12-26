import { parseArgs } from 'node:util';

export function usage(message) {
  console.error(message);
  process.exit(2);
}

export function readArgs(count = 0, options = {}, minimum = count) {
  let parsed;
  try {
    parsed = parseArgs({ options, allowPositionals: true, tokens: true });
  } catch (error) {
    usage(error.message);
  }
  const { positionals, values, tokens } = parsed;
  const seen = new Set();
  for (const token of tokens) {
    if (token.kind !== 'option') continue;
    if (seen.has(token.name)) usage('Supply --' + token.name + ' only once.');
    if (token.value === '') usage('Expected a value for --' + token.name);
    seen.add(token.name);
  }
  if (positionals.includes('')) usage('Positional arguments must be nonempty.');
  if (positionals.length < minimum || positionals.length > count) {
    if (!count) usage('Expected no positional arguments.');
    const expected = minimum === count ? count : minimum + ' to ' + count;
    usage(
      'Expected ' +
        expected +
        (count === 1 ? ' positional argument.' : ' positional arguments.'),
    );
  }
  return { positionals, values };
}
