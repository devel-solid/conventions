import * as fs from 'node:fs';
import { dirname } from 'node:path';
import { buildSkills } from '@devel-solid/conventions-skills';
import { getDefaultConventions } from '@devel-solid/conventions-default-conventions';
import {
  checkBundle,
  createBundleOptions,
  containedPath,
} from '@devel-solid/conventions-utils';
import { compose } from './inventory.mjs';

export async function assembleResources({ name, version }) {
  return compose(
    version,
    await buildSkills({ name, version }),
    getDefaultConventions(),
  );
}

export async function distribution(pkg) {
  const { build } = await import('esbuild');
  return bundle(await assembleResources(pkg), build);
}

export async function bundle({ inventory, skills, conventions }, compile) {
  const { outputFiles, metafile } = await compile({
    ...createBundleOptions('src/cli.mjs'),
    define: {
      __CONVENTIONS_INVENTORY__: JSON.stringify(JSON.stringify(inventory)),
    },
  });
  checkBundle(metafile);
  const files = new Map([['dist/cli.js', outputFiles[0].contents]]);
  for (const [id, tree] of Object.entries(skills))
    for (const [path, bytes] of Object.entries(tree))
      files.set('dist/assets/skills/' + id + '/' + path, bytes);
  for (const [file, bytes] of Object.entries(conventions))
    files.set('dist/assets/conventions/' + file, bytes);
  return files;
}

export function writeDistribution(root, files, io = fs) {
  const dist = containedPath(root, 'dist');
  if (io.lstatSync(dist, { throwIfNoEntry: false })?.isSymbolicLink())
    throw new Error('The dist directory must not use an alias.');
  io.rmSync(dist, { recursive: true, force: true });
  for (const [path, bytes] of files) {
    const file = containedPath(root, path);
    io.mkdirSync(dirname(file), { recursive: true });
    io.writeFileSync(file, bytes, {
      flag: 'wx',
      mode: path === 'dist/cli.js' ? 0o755 : 0o644,
    });
  }
}
