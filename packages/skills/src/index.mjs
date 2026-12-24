import { resolve } from 'node:path';
import { buildBundles, prepareSkills } from './utils/assemble.mjs';
import { createDisk } from '@devel-solid/conventions-utils';

export async function buildSkills({ name, version }) {
  const { build } = await import('esbuild');
  const directory = resolve(import.meta.dirname, '..');
  const skills = prepareSkills(directory, { name, version }, createDisk());
  return buildBundles(directory, skills, build);
}
