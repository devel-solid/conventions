import * as fs from 'node:fs';
import { dirname, resolve } from 'node:path/posix';
import { stringify } from 'yaml';
import {
  EngineError,
  PACKAGE_NAME,
  checkBundle,
  createBundleOptions,
  isTestPath,
  containedPath,
  decode,
  digest,
  inspect,
  validPackageVersion,
  validateSkills,
  walk,
} from '@devel-solid/conventions-utils';
import {
  getSkillSupport,
  getProductSkills,
  RUNTIME,
  NOTICES,
} from './support.mjs';

const SOURCE_ROOT = 'src/skills';

export function validateBundle(skills, { generated = true } = {}) {
  const support = getSkillSupport();
  const productSkills = Object.keys(support);
  const fail = (message, path) => {
    throw new EngineError('PACKAGE_RESOURCE', message, 3, path);
  };
  if (
    !skills ||
    Object.keys(skills).sort().join('\n') !==
      productSkills.toSorted().join('\n')
  )
    fail('Expected the complete product skill inventory.');
  try {
    const trees = productSkills.map((id) => {
      const files = skills[id],
        path = generated ? `.agents/skills/${id}` : `${SOURCE_ROOT}/${id}`;
      if (!files || typeof files !== 'object' || Array.isArray(files))
        fail('Expected an operational skill resource tree.', path);
      const test = Object.keys(files).find(isTestPath);
      if (test) fail('Unexpected test support: ' + test, path + '/' + test);
      for (const relative of support[id]) {
        if (!generated && relative === NOTICES) continue;
        const content = files[relative];
        if (
          !(content instanceof Uint8Array) ||
          !decode(content, `${path}/${relative}`).trim()
        )
          fail(
            `Missing or empty support: ${relative}. Restore the complete skill package.`,
            `${path}/${relative}`,
          );
      }
      return { id, path, files };
    });
    const headers = validateSkills(trees);
    if (!generated) return headers;
    const versions = new Set();
    for (const { path, fields } of headers) {
      if (
        fields.license !== 'MIT' ||
        fields.metadata?.generatedBy !== PACKAGE_NAME ||
        !validPackageVersion(fields.metadata?.generatorVersion)
      )
        fail(
          'Invalid generated operational skill provenance or license.',
          path,
        );
      versions.add(fields.metadata.generatorVersion);
    }
    if (versions.size !== 1)
      fail('Operational skill assets must share one generator version.');
  } catch (error) {
    if (error instanceof EngineError) fail(error.message, error.path);
    throw error;
  }
}

export function readSources(root, io) {
  if (!inspect(io, root, SOURCE_ROOT, 'directory'))
    throw new Error('Missing skill sources: ' + SOURCE_ROOT);
  const productSkills = getProductSkills();
  const sourceNames = io.names(resolve(root, SOURCE_ROOT));
  const unexpected = sourceNames.find(
    (entry) => !productSkills.includes(entry),
  );
  const missing = productSkills.find((id) => !sourceNames.includes(id));
  if (unexpected || missing)
    throw new Error(
      `Expected exactly the declared product skill directories. Check ${SOURCE_ROOT}/${unexpected ?? missing}`,
    );
  const skills = Object.fromEntries(
    productSkills.map((id) => {
      const base = `${SOURCE_ROOT}/${id}`;
      const files = walk(io, root, base).map((path) => [
        path.slice(base.length + 1),
        io.read(containedPath(root, path)),
      ]);
      return [id, Object.fromEntries(files)];
    }),
  );
  const headers = validateBundle(skills, { generated: false });
  for (const { fields, path } of headers) {
    if (
      Object.hasOwn(fields.metadata ?? {}, 'generatedBy') ||
      Object.hasOwn(fields.metadata ?? {}, 'generatorVersion')
    )
      throw new Error(
        `Generated provenance belongs only to derived assets. Check ${path}/SKILL.md`,
      );
    if (fields.license !== undefined && fields.license !== 'MIT')
      throw new Error(`Invalid maintained license. Check ${path}/SKILL.md`);
  }
  return { skills, headers };
}

export function prepareSkills(root, pkg, io) {
  if (pkg.name !== PACKAGE_NAME || !validPackageVersion(pkg.version))
    throw new Error(
      'Generator must use the actual package name and semantic version.',
    );
  const { skills, headers } = readSources(root, io);
  for (const { fields, body } of headers) {
    fields.license = 'MIT';
    fields.metadata = {
      ...fields.metadata,
      generatedBy: pkg.name,
      generatorVersion: pkg.version,
    };
    skills[fields.name]['SKILL.md'] = Buffer.from(
      `---\n${stringify(fields)}---\n${body}`,
    );
  }
  return skills;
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

export async function buildBundles(root, skills, bundleJS) {
  const licenses = new Map();
  async function bundle(base, path, define = {}) {
    const destination = base + path;
    const result = await bundleJS({
      ...createBundleOptions(containedPath(root, destination)),
      absWorkingDir: root,
      define,
      logLevel: 'silent',
    });
    checkBundle(result.metafile);
    for (const input of Object.keys(result.metafile.inputs)) {
      if (!input.includes('node_modules/')) {
        if (input.startsWith(SOURCE_ROOT + '/') && !input.startsWith(base))
          throw new Error('Foreign template in ' + destination + ': ' + input);
        continue;
      }
      // The shared module entry point also exposes parsers. Only include licenses
      // for dependencies that survive tree-shaking in this skill.
      if (
        !Object.values(result.metafile.outputs).some((output) =>
          Object.hasOwn(output.inputs, input),
        )
      )
        continue;
      if (path !== RUNTIME)
        throw new Error('Entrypoint duplicates a runtime dependency: ' + input);
      licenses.set(...licenseEntry(resolve(root, input)));
    }
    return Buffer.from(result.outputFiles[0].contents);
  }
  for (const [caller, files] of Object.entries(skills)) {
    licenses.clear();
    const base = `${SOURCE_ROOT}/${caller}/`;
    files[RUNTIME] = await bundle(base, RUNTIME);
    const runtime = digest(files[RUNTIME]);
    for (const path of Object.keys(files)) {
      if (path !== RUNTIME && path.endsWith('.mjs')) {
        files[path] = await bundle(base, path, {
          __CONVENTIONS_RUNTIME__: JSON.stringify({
            caller,
            entry: digest(files['SKILL.md']),
            runtime,
          }),
        });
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
    files[NOTICES] = Buffer.from(notices.join('\n\n'));
  }
  validateBundle(skills);
  return skills;
}
