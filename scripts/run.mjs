import { lstatSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { commandPath } from './helpers/catalog.mjs';

try {
  const { scripts } = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  const file = resolve(
    import.meta.dirname,
    '..',
    commandPath(scripts, process.env.npm_lifecycle_event),
  );
  const directory = dirname(file);
  for (const dir of [dirname(directory), directory])
    if (!lstatSync(dir).isDirectory())
      throw new Error('Unsafe command directory ' + dir);
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1)
    throw new Error('Unsafe command ' + file);
  await import(pathToFileURL(file));
} catch (error) {
  console.error(
    error instanceof SyntaxError
      ? 'Invalid syntax or JSON evidence'
      : error.message,
  );
  process.exitCode ||= error.status || 1;
}
