import { digest } from '../../src/load-runtime.mjs';
import {
  PACKAGE_NAME,
  BUILD_SKILL,
  RUNTIME,
  NOTICES,
} from '../../src/product.mjs';
import * as fs from 'node:fs';
import { dirname, resolve } from 'node:path/posix';
import { disk, inspect, walk } from '../../src/io.mjs';
import { build } from 'esbuild';
import { decode, frontmatter } from '../../src/markdown.mjs';
import {
  stringifyYaml,
  PRODUCT_SKILLS,
  validPackageVersion,
} from '../../src/contracts.mjs';
import { validateProductResources } from '../../src/resources.mjs';
import { containedPath } from '../../src/paths.mjs';

function readSkills(root, io = disk) {
  if (
    !inspect(io, root, 'skills', 'directory') ||
    io.names(resolve(root, 'skills')).sort().join('\n') !==
      [...PRODUCT_SKILLS].sort().join('\n')
  )
    throw new Error('Expected exactly the declared product skill directories.');
  const skills = {};
  for (const id of PRODUCT_SKILLS) {
    const directory = `skills/${id}`;
    skills[id] = Object.fromEntries(
      walk(io, root, directory).map((path) => [
        path.slice(directory.length + 1),
        io.read(containedPath(root, path)),
      ]),
    );
  }
  return { skills };
}

export function prepareSkills(
  root,
  pkg = JSON.parse(fs.readFileSync(resolve(root, 'package.json'), 'utf8')),
  io = disk,
) {
  const resources = readSkills(root, io);
  validateProductResources(resources, { generated: false });
  if (pkg.name !== PACKAGE_NAME || !validPackageVersion(pkg.version))
    throw new Error(
      'Generator must use the actual package name and semantic version.',
    );
  for (const [id, files] of Object.entries(resources.skills)) {
    const { fields, body } = frontmatter(decode(files['SKILL.md'], id), id);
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
    files['SKILL.md'] = Buffer.from(
      `---\n${stringifyYaml(fields)}---\n${body}`,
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
  { skills },
  output = resolve(root, 'dist/assets'),
) {
  const shared = 'skills/' + BUILD_SKILL + '/' + RUNTIME;
  const licenses = new Map();
  async function bundle(destination, define = {}) {
    const result = await build({
      absWorkingDir: root,
      entryPoints: [resolve(root, destination)],
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node22',
      outfile: containedPath(output, destination),
      metafile: true,
      define,
      minifyWhitespace: destination === shared,
      banner: {
        js: "import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);",
      },
      legalComments: 'eof',
      logLevel: 'silent',
    });
    for (const input of Object.keys(result.metafile.inputs)) {
      if (!input.includes('node_modules/')) continue;
      if (destination !== shared)
        throw new Error('Entrypoint duplicates a runtime dependency: ' + input);
      licenses.set(...licenseEntry(resolve(root, input)));
    }
  }
  await bundle(shared);
  const runtime = digest(fs.readFileSync(containedPath(output, shared)));
  const buildEntry = digest(skills[BUILD_SKILL]['SKILL.md']);
  for (const [caller, files] of Object.entries(skills)) {
    for (const [path, content] of Object.entries(files)) {
      const destination = `skills/${caller}/${path}`;
      if (destination === shared) continue;
      if (path.endsWith('.mjs')) {
        await bundle(destination, {
          __BUNDLED__: 'true',
          __CONVENTIONS_RUNTIME__: JSON.stringify({
            caller,
            entry: digest(files['SKILL.md']),
            build: buildEntry,
            runtime,
          }),
        });
      } else {
        const file = containedPath(output, destination);
        fs.mkdirSync(dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
      }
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
    resolve(output, 'skills', BUILD_SKILL, NOTICES),
    notices.join('\n\n'),
  );

  return readSkills(output);
}
