import { isBuiltin } from 'node:module';
import { isTestPath } from './product.mjs';

export function createBundleOptions(entry) {
  return {
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    write: false,
    metafile: true,
    minify: true,
    banner: {
      js: "import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);",
    },
    legalComments: 'eof',
  };
}

const testRunner = (path) =>
  path === 'node:test' || path.startsWith('node:test/');

export function checkBundle({ inputs, outputs }) {
  for (const [input, { imports }] of Object.entries(inputs)) {
    if (isTestPath(input) || imports.some(({ path }) => testRunner(path)))
      throw new Error('Test-only bundle input: ' + input);
    // esbuild represents injected runtime metadata as a virtual module.
    if (input === '<define:__CONVENTIONS_RUNTIME__>') continue;
    if (!input.startsWith('src/') && !input.startsWith('node_modules/'))
      throw new Error('Checkout-only bundle input: ' + input);
  }
  for (const [output, { imports }] of Object.entries(outputs))
    for (const { path } of imports) {
      if (testRunner(path))
        throw new Error(`Test-only dependency in ${output}: ${path}`);
      if (!isBuiltin(path))
        throw new Error(`Unbundled dependency in ${output}: ${path}`);
    }
}
