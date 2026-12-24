import { copyFileSync, lstatSync, rmSync } from 'node:fs';
import {
  packageAssets,
  prepareResources,
} from '../../helpers/package-assets.mjs';

if (lstatSync('dist', { throwIfNoEntry: false })?.isSymbolicLink())
  throw new Error('The dist directory must not use an alias.');
rmSync('dist', { recursive: true, force: true });
const root = process.cwd();
await packageAssets(root, prepareResources(root));
copyFileSync('src/cli/cli.mjs', 'dist/cli.js');
