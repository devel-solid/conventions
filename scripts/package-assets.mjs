import { digest } from '../src/load-runtime.mjs';
import {
  PACKAGE_NAME,
  BUILD_SKILL,
  RUNTIME,
  NOTICES,
} from '../src/product.mjs';
import * as fs from 'node:fs';
import { dirname, relative, resolve } from 'node:path/posix';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { frontmatter } from '../src/markdown.mjs';
import {
  stringifyYaml,
  PRODUCT_SKILLS,
  validPackageVersion,
} from '../src/contracts.mjs';
import { validateProductResources } from '../src/resources.mjs';
import { uniquePaths, containedPath } from '../src/paths.mjs';
export function collectResources(root, io = fs) {
  root = io.realpathSync(root);
  const resources = [];
  function collect(source) {
    const absolute = containedPath(root, source);
    let current = root;
    for (const part of relative(root, absolute).split('/')) {
      current = resolve(current, part);
      const stat = io.lstatSync(current);
      if (stat.isSymbolicLink() || (stat.isFile() && stat.nlink > 1))
        throw new Error(`Unsafe source ${source}.`);
    }
    const stat = io.lstatSync(absolute);
    if (stat.isDirectory())
      for (const name of io.readdirSync(absolute).sort())
        collect(`${source}/${name}`);
    else if (stat.isFile())
      resources.push({
        destination: source,
        content: io.readFileSync(absolute),
      });
    else throw new Error(`Nonregular resource ${source}.`);
  }
  const names = io.readdirSync(resolve(root, 'skills')).sort();
  if (names.join('\n') !== [...PRODUCT_SKILLS].sort().join('\n'))
    throw new Error('Expected exactly the declared product skill directories.');
  for (const name of PRODUCT_SKILLS) collect(`skills/${name}`);
  uniquePaths(resources.map((r) => r.destination));
  const skills = Object.fromEntries(
    PRODUCT_SKILLS.map((id) => [
      id,
      Object.fromEntries(
        resources
          .filter((r) => r.destination.startsWith(`skills/${id}/`))
          .map((r) => [r.destination.slice(`skills/${id}/`.length), r.content]),
      ),
    ]),
  );
  validateProductResources({ skills }, { generated: false });
  return resources;
}
export function stampSkill(content, pkg, path) {
  const header = frontmatter(Buffer.from(content).toString('utf8'), path);
  if (!header) throw new Error(`Missing skill metadata ${path}.`);
  if (pkg.name !== PACKAGE_NAME || !validPackageVersion(pkg.version))
    throw new Error(
      'Generator must use the actual package name and semantic version.',
    );
  if (
    header.fields.metadata !== undefined &&
    (!header.fields.metadata ||
      typeof header.fields.metadata !== 'object' ||
      Array.isArray(header.fields.metadata) ||
      Object.values(header.fields.metadata).some((v) => typeof v !== 'string'))
  )
    throw new Error('Skill metadata must contain string values.');
  if (
    Object.hasOwn(header.fields.metadata ?? {}, 'generatedBy') ||
    Object.hasOwn(header.fields.metadata ?? {}, 'generatorVersion')
  )
    throw new Error(
      'Generated provenance belongs only to derived assets, never maintained source stamps or placeholders.',
    );
  if (header.fields.license !== undefined && header.fields.license !== 'MIT')
    throw new Error('Invalid maintained license.');
  const fields = {
    ...header.fields,
    license: 'MIT',
    metadata: {
      ...header.fields.metadata,
      generatedBy: pkg.name,
      generatorVersion: pkg.version,
    },
  };
  return Buffer.from(`---\n${stringifyYaml(fields)}---\n${header.body}`);
}
function packageOf(input) {
  let directory = dirname(resolve(input));
  while (true) {
    const file = resolve(directory, 'package.json');
    if (fs.existsSync(file))
      return {
        root: directory,
        pkg: JSON.parse(fs.readFileSync(file, 'utf8')),
      };
    const parent = dirname(directory);
    if (parent === directory) return;
    directory = parent;
  }
}
export async function packageAssets(
  root,
  { output = resolve(root, 'dist/assets') } = {},
) {
  const resources = collectResources(root),
    pkg = JSON.parse(fs.readFileSync(resolve(root, 'package.json'), 'utf8'));
  const shared = 'skills/' + BUILD_SKILL + '/' + RUNTIME;
  const entries = new Map();
  for (const { destination, content } of resources) {
    const file = containedPath(output, destination);
    fs.mkdirSync(dirname(file), { recursive: true });
    if (destination.endsWith('/SKILL.md')) {
      const stamped = stampSkill(content, pkg, destination);
      entries.set(destination.split('/')[1], digest(stamped));
      fs.writeFileSync(file, stamped);
    } else if (!destination.endsWith('.mjs')) fs.writeFileSync(file, content);
  }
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
      const owner = packageOf(resolve(root, input));
      if (!owner) throw new Error('Missing license owner: ' + input);
      licenses.set(owner.pkg.name + '@' + owner.pkg.version, owner.root);
    }
  }
  await bundle(shared);
  const runtime = digest(fs.readFileSync(containedPath(output, shared)));
  for (const { destination } of resources) {
    if (destination === shared || !destination.endsWith('.mjs')) continue;
    const caller = destination.split('/')[1];
    await bundle(destination, {
      __BUNDLED__: 'true',
      __CONVENTIONS_RUNTIME__: JSON.stringify({
        caller,
        entry: entries.get(caller),
        build: entries.get(BUILD_SKILL),
        runtime,
      }),
    });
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
  return resources.length;
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
)
  await packageAssets(fileURLToPath(new URL('../', import.meta.url)));
