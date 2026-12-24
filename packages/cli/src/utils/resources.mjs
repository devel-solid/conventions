import { fileURLToPath } from 'node:url';
import { basename, join } from 'node:path/posix';
import {
  PACKAGE_NAME,
  isTestPath,
  EngineError,
  containedPath,
  decode,
  validPackageVersion,
  validateSkills,
  createDisk,
  inspect,
  walk,
  validateConventions,
  digest,
} from '@devel-solid/conventions-utils';

export function loadResources(inventory) {
  const root = fileURLToPath(new URL('./assets', import.meta.url));
  return readPackageResources(createDisk(), root, inventory);
}
export function readPackageResources(io, root, inventory) {
  function tree(directory) {
    if (!inspect(io, root, directory, 'directory'))
      throw new EngineError(
        'PACKAGE_RESOURCE',
        `Missing package resource: ${directory}.`,
        3,
      );
    return Object.fromEntries(
      walk(io, root, directory, { bundled: true }).map((path) => [
        path.slice(directory.length + 1),
        io.read(containedPath(root, path)),
      ]),
    );
  }
  if (
    !inspect(io, root, 'skills', 'directory') ||
    io.names(join(root, 'skills')).sort().join('\n') !==
      Object.keys(inventory.skills).sort().join('\n')
  )
    throw new EngineError(
      'PACKAGE_RESOURCE',
      'Expected exactly the declared product skill directories.',
      3,
      'skills',
    );
  const extra = io
    .names(root)
    .find((name) => name !== 'skills' && name !== 'conventions');
  if (extra)
    throw new EngineError(
      'PACKAGE_RESOURCE',
      'Unexpected package asset.',
      3,
      extra,
    );
  return {
    inventory,
    conventions: tree('conventions'),
    skills: Object.fromEntries(
      Object.keys(inventory.skills).map((name) => [
        name,
        tree(`skills/${name}`),
      ]),
    ),
  };
}

function fail(message, path) {
  throw new EngineError('PACKAGE_RESOURCE', message, 3, path);
}

function verifyBytes(bytes, hash, path) {
  if (!(bytes instanceof Uint8Array) || digest(bytes) !== hash)
    fail('Missing or altered package resource.', path);
}

export function validateProductResources({ skills, conventions, inventory }) {
  const { defaults, version } = inventory;
  if (!conventions || Object.keys(conventions).length !== defaults.length)
    fail('Expected the complete default convention inventory.', 'conventions');
  if (
    !skills ||
    Object.keys(skills).length !== Object.keys(inventory.skills).length
  )
    fail('Expected the complete product skill inventory.', 'skills');
  try {
    const inputs = defaults.map(({ path, hash }) => {
      const bytes = conventions[basename(path)];
      verifyBytes(bytes, hash, path);
      return { path: 'conventions/' + path, text: decode(bytes, path) };
    });
    for (const [index, rule] of validateConventions(inputs).entries())
      if (rule.defaultConvention !== defaults[index].id)
        fail('Incorrect defaultConvention identity.', rule.path);

    const trees = Object.entries(inventory.skills).map(([id, expected]) => {
      const files = skills[id],
        path = '.agents/skills/' + id;
      if (!files) fail('Missing skill tree.', path);
      for (const [file, hash] of Object.entries(expected))
        verifyBytes(files[file], hash, path + '/' + file);
      for (const file of Object.keys(files))
        if (isTestPath(file) || !Object.hasOwn(expected, file))
          fail('Unexpected skill support.', path + '/' + file);
      return { id, path, files };
    });
    for (const { path, fields } of validateSkills(trees))
      if (
        fields.license !== 'MIT' ||
        fields.metadata?.generatedBy !== PACKAGE_NAME ||
        fields.metadata.generatorVersion !== version ||
        !validPackageVersion(version)
      )
        fail(
          'Invalid generated operational skill provenance or license.',
          path,
        );
  } catch (error) {
    if (error instanceof EngineError) fail(error.message, error.path);
    throw error;
  }
}
