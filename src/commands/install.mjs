import { fileURLToPath } from 'node:url';
import { join } from 'node:path/posix';
import {
  PACKAGE_NAME,
  CONVENTION_ROOT,
  PRODUCT_SKILLS,
  DISTRIBUTED_SUPPORT,
  NOTICES,
  TEST_PATH,
} from '../helpers/product.mjs';
import { EngineError, containedPath, uniquePaths } from '../helpers/paths.mjs';
import { decode, frontmatter } from '../helpers/markdown.mjs';
import { validPackageVersion, validateSkill } from '../helpers/resources.mjs';
import { validateResourceLinks } from '../helpers/links.mjs';
import { disk, inspect, walk, read } from '../helpers/io.mjs';
import { compare } from '../helpers/effects.mjs';
function loadResources() {
  // The CLI resolves its own installed asset engine, never a mutable project copy.
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  return readPackageResources(disk, root);
}
export function readPackageResources(io, root) {
  function tree(directory) {
    if (!inspect(io, root, directory, 'directory'))
      throw new EngineError(
        'PACKAGE_RESOURCE',
        `Missing package resource: ${directory}.`,
        3,
      );
    return Object.fromEntries(
      walk(io, root, directory, true).map((path) => [
        path.slice(directory.length + 1),
        io.read(containedPath(root, path)),
      ]),
    );
  }
  return {
    skills: Object.fromEntries(
      PRODUCT_SKILLS.map((name) => [name, tree(`skills/${name}`)]),
    ),
  };
}
function directoryPaths(files) {
  const paths = new Set();
  for (const file of files) {
    const parts = file.split('/');
    for (let i = 1; i < parts.length; i++)
      paths.add(parts.slice(0, i).join('/'));
  }
  return paths;
}
function allDirectories(io, root, directory) {
  if (!inspect(io, root, directory, 'directory')) return [];
  const result = [];
  for (const name of io.names(containedPath(root, directory))) {
    const path = `${directory}/${name}`;
    if (inspect(io, root, path)?.kind === 'directory')
      result.push(...allDirectories(io, root, path), path);
  }
  return result;
}
function replaceTree(io, root, directory, files, effects) {
  const expected = new Set(Object.keys(files).map((p) => `${directory}/${p}`));
  const existingFiles = walk(io, root, directory);
  const existingDirectories = inspect(io, root, directory, 'directory')
    ? [...allDirectories(io, root, directory), directory]
    : [];
  const expectedDirectories = directoryPaths([...expected]);
  const removedFiles = existingFiles.filter((p) => !expected.has(p));
  const removedDirectories = existingDirectories.filter(
    (p) => !expectedDirectories.has(p),
  );
  for (const path of removedFiles)
    effects.push({ path, action: 'delete', previous: read(io, root, path) });
  for (const path of removedDirectories)
    effects.push({ path, action: 'delete', directory: true });
  const removed = [...removedFiles, ...removedDirectories].map((p) =>
    containedPath(root, p),
  );
  const hidden = (absolute) =>
    removed.some((p) => absolute === p || absolute.startsWith(p + '/'));
  const prospective = {
    ...io,
    info: (absolute) => (hidden(absolute) ? undefined : io.info(absolute)),
    names: (absolute) =>
      io.names(absolute).filter((name) => !hidden(join(absolute, name))),
  };
  for (const [relative, content] of Object.entries(files).sort(([a], [b]) =>
    a === 'SKILL.md' ? -1 : b === 'SKILL.md' ? 1 : a < b ? -1 : a > b ? 1 : 0,
  )) {
    const change = compare(
      prospective,
      root,
      directory + '/' + relative,
      content,
    );
    if (change) effects.push(change);
  }
}
function installedIdentity(io, root, id) {
  const path = `.agents/skills/${id}/SKILL.md`;
  if (!inspect(io, root, path, 'file')) return undefined;
  try {
    const fields = frontmatter(
      decode(read(io, root, path), path),
      path,
    )?.fields;
    return (
      fields?.name === id &&
      fields.metadata?.generatedBy === PACKAGE_NAME &&
      validPackageVersion(fields.metadata?.generatorVersion)
    );
  } catch {
    return false;
  }
}
export function install(io, root, resources = loadResources()) {
  validateProductResources(resources);
  const installed = PRODUCT_SKILLS.map((id) => {
    const path = `.agents/skills/${id}`;
    const exists = inspect(io, root, path, 'directory');
    return {
      id,
      path,
      exists,
      identity: exists ? installedIdentity(io, root, id) : undefined,
    };
  });
  const recognized = installed.some(({ identity }) => identity === true);
  for (const { path, exists, identity } of installed)
    if (
      exists &&
      (identity === false ||
        (identity === undefined &&
          !recognized &&
          io.names(containedPath(root, path)).length))
    )
      throw new EngineError(
        'SKILL_CONFLICT',
        'Skill ownership is ambiguous. Preserve or move this tree before running conventions install.',
        2,
        path,
      );
  const effects = [];
  if (!inspect(io, root, CONVENTION_ROOT, 'directory'))
    effects.push({ path: CONVENTION_ROOT, action: 'create', directory: true });
  for (const { id, path } of installed)
    replaceTree(io, root, path, resources.skills[id], effects);
  return effects;
}

export function validateSkills(skills) {
  const skillRoots = skills.map((s) => s.path);
  return skills.map((s) => {
    uniquePaths(Object.keys(s.files));
    const parsed = validateSkill(s.files, s.path);
    if (parsed.name !== s.id)
      throw new EngineError(
        'SKILL_ID',
        `Skill name ${parsed.name} does not match directory ${s.id}.`,
        2,
        s.path,
      );
    for (const [relative, content] of Object.entries(s.files))
      if (/\.(?:md|mdx)$/iu.test(relative)) {
        const text =
          relative === 'SKILL.md'
            ? parsed.header.body
            : decode(content, `${s.path}/${relative}`);
        validateResourceLinks(text, `${s.path}/${relative}`, {
          kind: 'skill',
          ownRoot: s.path,
          ownFiles: s.files,
          skillRoots,
        });
      }
    return { path: s.path, fields: parsed.header.fields };
  });
}

export function validateProductResources(resources, { generated = true } = {}) {
  const fail = (message, path) => {
    throw new EngineError('PACKAGE_RESOURCE', message, 3, path);
  };
  if (
    !resources?.skills ||
    typeof resources.skills !== 'object' ||
    Array.isArray(resources.skills) ||
    Object.keys(resources.skills).sort().join('\n') !==
      [...PRODUCT_SKILLS].sort().join('\n')
  )
    fail('Expected the complete product skill inventory.');
  try {
    const skills = PRODUCT_SKILLS.map((id) => {
      const files = resources.skills[id],
        path = `.agents/skills/${id}`;
      if (!files || typeof files !== 'object' || Array.isArray(files))
        fail('Expected an operational skill resource tree.', path);
      const test = Object.keys(files).find((file) => TEST_PATH.test(file));
      if (test) fail('Unexpected test support: ' + test, path + '/' + test);
      for (const relative of DISTRIBUTED_SUPPORT[id]) {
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
    const headers = validateSkills(skills);
    const versions = new Set();
    if (generated) {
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
    }
  } catch (error) {
    if (error instanceof EngineError) fail(error.message, error.path);
    throw error;
  }
}
