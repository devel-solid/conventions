import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packageRoot, regular } from './lib.mjs';

export function parseArgs(args) {
  const options = {};
  for (let at = 0; at < args.length; at++) {
    const flag = args[at];
    if (
      !['--repo-root', '--archive'].includes(flag) ||
      flag in options ||
      !args[at + 1] ||
      args[at + 1].startsWith('--')
    )
      throw new Error(`Invalid or repeated option: ${flag}`);
    options[flag] = args[++at];
  }
  return options;
}

import {
  readArchive,
  inspectArchive,
  inspectMetadata,
  preparedFiles,
} from './candidate.mjs';
export { readArchive, inspectArchive, inspectMetadata };
export function verifyPack(packed, candidate, archive) {
  assert.equal(resolve(packed.filename), resolve(archive));
  for (const key of ['name', 'version', 'integrity'])
    assert.equal(packed[key], candidate[key], `Pack mismatch: ${key}`);
}

export function validate(start = process.cwd(), options = {}, io = fs) {
  const root = packageRoot(start, io);
  const file = resolve(root, 'package.json');
  regular(file, io);
  const pkg = JSON.parse(io.readFileSync(file, 'utf8'));
  inspectMetadata(pkg);
  regular(resolve(root, 'README.md'), io);
  regular(resolve(root, 'LICENSE'), io);
  let candidate = {
    name: pkg.name,
    version: pkg.version,
    tag: 'conventions-v' + pkg.version,
  };
  if (options.archive) {
    regular(resolve(options.archive), io);
    candidate = inspectArchive(
      io.readFileSync(resolve(options.archive)),
      pkg,
      preparedFiles(root, io),
    );
  }
  return { ok: true, root, candidate };
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  try {
    const options = parseArgs(process.argv.slice(2));
    console.log(
      JSON.stringify(
        validate(options['--repo-root'], {
          archive: options['--archive'],
        }),
      ),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
