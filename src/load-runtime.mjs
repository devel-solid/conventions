import * as nodeFs from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BUILD_SKILL, RUNTIME } from './product.mjs';

const fold = (value) => value.normalize('NFC').toLowerCase();
// Git may convert LF to CRLF on checkout. Preserve all other text, including BOM.
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
export function digest(bytes) {
  const text = typeof bytes === 'string' ? bytes : utf8.decode(bytes);
  return createHash('sha256')
    .update(text.replaceAll('\r\n', '\n'))
    .digest('hex');
}

function safeFile(file, projectRoot, fs) {
  const absolute = resolve(file),
    chain = [];
  let current = absolute;
  while (true) {
    chain.unshift(current);
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  const rootIndex = chain.indexOf(projectRoot);
  if (rootIndex < 0) throw new Error('Skill path outside the project.');
  for (let i = 0; i < chain.length; i++) {
    const path = chain[i],
      stat = fs.lstatSync(path),
      leaf = i === chain.length - 1;
    if (
      stat.isSymbolicLink() ||
      (!leaf && !stat.isDirectory()) ||
      (leaf && !stat.isFile()) ||
      (stat.isFile() && stat.nlink > 1)
    )
      throw new Error('Unsafe linked, aliased, or nonregular skill path.');
    if (i > rootIndex) {
      const actual = path.slice(chain[i - 1].length).replace(/^[/\\]/u, '');
      if (
        fs
          .readdirSync(chain[i - 1])
          .some((name) => fold(name) === fold(actual) && name !== actual)
      )
        throw new Error('Portable path alias in skill discovery.');
    }
  }
  return absolute;
}

// Pin the stamped entries (including generator and version) and engine bytes.
// The source entrypoints use the local modules only in the developer checkout.
export async function verifiedRuntime(
  directory,
  expected,
  { fs = nodeFs, load = (url) => import(url) } = {},
) {
  try {
    // The installed directory is <project>/.agents/skills.
    const projectRoot = resolve(directory, '../..');
    const base = join(directory, BUILD_SKILL);
    const runtime = join(base, RUNTIME);
    for (const [file, hash] of [
      [join(directory, expected.caller, 'SKILL.md'), expected.entry],
      [join(base, 'SKILL.md'), expected.build],
      [runtime, expected.runtime],
    ]) {
      if (digest(fs.readFileSync(safeFile(file, projectRoot, fs))) !== hash)
        throw new Error('Mismatched resource ' + file);
    }
    return await load(pathToFileURL(runtime).href);
  } catch (error) {
    throw new Error(
      'Shared runtime unavailable. Run conventions install to repair this project. ' +
        error.message,
      { cause: error },
    );
  }
}

export async function loadRuntime(url) {
  if (typeof __BUNDLED__ === 'undefined') return import('./index.mjs');
  const directory = fileURLToPath(new URL('../../', url));
  try {
    return await verifiedRuntime(directory, __CONVENTIONS_RUNTIME__);
  } catch (error) {
    if (
      !process.argv[1] ||
      pathToFileURL(resolve(process.argv[1])).href !== url
    )
      throw error;
    // The normal diagnostic helpers live in the unavailable runtime.
    const result = {
      schemaVersion: 1,
      command: process.argv[2] ?? 'unknown',
      ok: false,
      changes: [],
      diagnostics: [{ code: 'RUNTIME_UNAVAILABLE', message: error.message }],
    };
    nodeFs.writeSync(1, JSON.stringify(result) + '\n');
    process.exit(3);
  }
}
