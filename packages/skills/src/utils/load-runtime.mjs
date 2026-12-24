import { writeSync } from 'node:fs';
import { dirname, basename, join, resolve, relative } from 'node:path/posix';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createDisk, inspect, digest } from '@devel-solid/conventions-utils';
import { RUNTIME } from './support.mjs';

async function verifiedRuntime(
  base,
  expected,
  { io = createDisk(), load = (url) => import(url) } = {},
) {
  const parent = dirname(base);
  const root = parent.endsWith('/.agents/skills')
    ? resolve(parent, '../..')
    : parent;
  try {
    if (basename(base) !== expected.caller)
      throw new Error('Mismatched skill ' + base);
    for (const [name, hash] of [
      ['SKILL.md', expected.entry],
      [RUNTIME, expected.runtime],
    ]) {
      const file = join(base, name);
      if (
        !inspect(io, root, relative(root, file), 'file') ||
        digest(io.read(file)) !== hash
      )
        throw new Error('Missing or mismatched resource ' + file);
    }
    return await load(pathToFileURL(join(base, RUNTIME)).href);
  } catch (error) {
    throw new Error(
      'Skill runtime unavailable. Run conventions install to repair this project. ' +
        error.message,
      { cause: error },
    );
  }
}

export async function loadRuntime(
  url,
  {
    expected = typeof __CONVENTIONS_RUNTIME__ === 'undefined'
      ? undefined
      : __CONVENTIONS_RUNTIME__,
    ...dependencies
  } = {},
) {
  const base = fileURLToPath(new URL('../', url));
  if (!expected) return import(pathToFileURL(join(base, RUNTIME)).href);
  try {
    return await verifiedRuntime(base, expected, dependencies);
  } catch (error) {
    if (
      !process.argv[1] ||
      pathToFileURL(resolve(process.argv[1])).href !== url
    )
      throw error;
    writeSync(
      1,
      JSON.stringify({
        schemaVersion: 1,
        command: url.endsWith('/validate.mjs')
          ? 'validate'
          : (process.argv[2] ?? 'unknown'),
        ok: false,
        changes: [],
        diagnostics: [{ code: 'RUNTIME_UNAVAILABLE', message: error.message }],
      }) + '\n',
    );
    process.exit(3);
  }
}
