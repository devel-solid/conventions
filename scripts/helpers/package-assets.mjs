import {
  PACKAGE_NAME,
  digest,
  RUNTIME,
  NOTICES,
  TEST_PATH,
} from '../../src/cli/helpers/product.mjs';
import * as fs from 'node:fs';
import { dirname, resolve } from 'node:path/posix';
import { disk, inspect } from '../../src/cli/helpers/io.mjs';
import { build } from 'esbuild';
import { stringify } from 'yaml';
import { validPackageVersion } from '../../src/cli/helpers/resources.mjs';
import {
  readPackageResources,
  validateProductResources,
} from '../../src/cli/commands/install.mjs';
import { containedPath } from '../../src/cli/helpers/paths.mjs';

export function prepareResources(
  root,
  pkg = JSON.parse(fs.readFileSync(resolve(root, 'package.json'), 'utf8')),
  io = disk,
) {
  if (!inspect(io, root, 'src/templates', 'directory'))
    throw new Error('Missing src/templates');
  const resources = readPackageResources(io, resolve(root, 'src/templates'), {
    bundled: false,
  });
  const headers = validateProductResources(resources, { generated: false });
  if (pkg.name !== PACKAGE_NAME || !validPackageVersion(pkg.version))
    throw new Error(
      'Generator must use the actual package name and semantic version.',
    );
  for (const { fields, body } of headers) {
    if (
      Object.hasOwn(fields.metadata ?? {}, 'generatedBy') ||
      Object.hasOwn(fields.metadata ?? {}, 'generatorVersion')
    )
      throw new Error('Generated provenance belongs only to derived assets.');
    if (fields.license !== undefined && fields.license !== 'MIT')
      throw new Error('Invalid maintained license.');
    fields.license = 'MIT';
    fields.metadata = {
      ...fields.metadata,
      generatedBy: pkg.name,
      generatorVersion: pkg.version,
    };
    resources.skills[fields.name]['SKILL.md'] = Buffer.from(
      `---\n${stringify(fields)}---\n${body}`,
    );
  }
  return resources;
}

function licenseEntry(input) {
  let directory = dirname(input);
  while (true) {
    const file = resolve(directory, 'package.json');
    if (fs.existsSync(file)) {
      const { name, version } = JSON.parse(fs.readFileSync(file, 'utf8'));
      return [name + '@' + version, directory];
    }
    const parent = dirname(directory);
    if (parent === directory)
      throw new Error('Missing license owner: ' + input);
    directory = parent;
  }
}

export async function packageAssets(
  root,
  { skills, conventions },
  output = resolve(root, 'dist/assets'),
  bundleJS = build,
) {
  const licenses = new Map();
  async function bundle(base, path, define = {}) {
    const destination = base + path;
    const result = await bundleJS({
      absWorkingDir: root,
      entryPoints: [resolve(root, 'src/templates', destination)],
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node22',
      outfile: containedPath(output, destination),
      metafile: true,
      define,
      minify: true,
      banner: {
        js: "import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);",
      },
      legalComments: 'eof',
      logLevel: 'silent',
    });
    for (const [input, { imports }] of Object.entries(result.metafile.inputs)) {
      if (!input.includes('node_modules/')) {
        if (
          TEST_PATH.test(input) ||
          imports.some(({ path }) => /^node:test(?:\/|$)/u.test(path))
        )
          throw new Error('Test-only bundle input: ' + input);
        if (
          input.startsWith('src/templates/') &&
          !input.startsWith('src/templates/' + base)
        )
          throw new Error('Foreign template in ' + destination + ': ' + input);
        continue;
      }
      if (!destination.endsWith('/' + RUNTIME))
        throw new Error('Entrypoint duplicates a runtime dependency: ' + input);
      licenses.set(...licenseEntry(resolve(root, input)));
    }
  }
  for (const [caller, files] of Object.entries(skills)) {
    licenses.clear();
    const base = 'skills/' + caller + '/';
    await bundle(base, RUNTIME);
    const runtime = digest(
      fs.readFileSync(containedPath(output, base + RUNTIME)),
    );
    for (const [path, content] of Object.entries(files)) {
      const destination = base + path;
      if (path === RUNTIME) continue;
      if (path.endsWith('.mjs')) {
        await bundle(base, path, {
          __CONVENTIONS_RUNTIME__: JSON.stringify({
            caller,
            entry: digest(files['SKILL.md']),
            runtime,
          }),
        });
      } else {
        const file = containedPath(output, destination);
        fs.mkdirSync(dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
      }
    }
    const notices = [];
    for (const name of [...licenses.keys()].sort()) {
      const dir = licenses.get(name);
      const files = fs
        .readdirSync(dir)
        .filter((f) => /^(?:licen[cs]e|copying|notice)(?:\.|$)/iu.test(f))
        .sort();
      if (!files.length) throw new Error('Missing license for ' + name);
      for (const file of files) {
        const path = resolve(dir, file);
        if (!fs.lstatSync(path).isFile())
          throw new Error('Unsafe license ' + path);
        notices.push(
          name + ' / ' + file + '\n\n' + fs.readFileSync(path, 'utf8'),
        );
      }
    }
    fs.writeFileSync(
      containedPath(output, base + NOTICES),
      notices.join('\n\n'),
    );
  }
  for (const [name, content] of Object.entries(conventions)) {
    const file = containedPath(output, 'conventions/' + name);
    fs.mkdirSync(dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  const result = readPackageResources(disk, output, { bundled: false });
  validateProductResources(result);
  return result;
}
