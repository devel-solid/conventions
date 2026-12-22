import { writeSync } from 'node:fs';
import { dirname, basename, join, resolve, relative } from 'node:path/posix';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { disk, inspect, checkRoot, assertProjectTarget } from './io.mjs';
import { RUNTIME, digest } from './product.mjs';

async function verifiedRuntime(
  base,
  expected,
  { io = disk, load = (url) => import(url) } = {},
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

export async function validate(url) {
  const { validateInputs } = await loadRuntime(url);
  const result = {
    schemaVersion: 1,
    command: 'validate',
    ok: true,
    changes: [],
    diagnostics: [],
  };
  try {
    const { values, tokens } = parseArgs({
      tokens: true,
      options: { 'repo-root': { type: 'string' }, json: { type: 'boolean' } },
    });
    if (
      !values['repo-root']?.trim() ||
      new Set(tokens.map((t) => t.name)).size !== tokens.length
    )
      throw new TypeError('Use --repo-root <directory> and --json.');
    const root = checkRoot(disk, values['repo-root']);
    assertProjectTarget(disk, root);
    validateInputs(root);
  } catch (error) {
    result.ok = false;
    const usage = error instanceof TypeError;
    process.exitCode = usage ? 2 : (error.exitCode ?? 3);
    result.diagnostics.push({
      code: usage ? 'USAGE' : (error.code ?? 'IO_FAILURE'),
      path: error.path,
      message: error.message,
    });
  }
  process.stdout.write(JSON.stringify(result) + '\n');
}
