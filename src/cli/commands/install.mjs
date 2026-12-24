import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path/posix';
import {
  PACKAGE_NAME,
  CONVENTION_ROOT,
  DEFAULT_CONVENTION_ROOT,
  DEFAULT_CONVENTIONS,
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
import { validateConventions } from './validate.mjs';
export function loadResources() {
  // The CLI resolves its own installed asset engine, never a mutable project copy.
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  return readPackageResources(disk, root);
}
export function readPackageResources(io, root, { bundled = true } = {}) {
  function tree(directory) {
    if (!inspect(io, root, directory, 'directory'))
      throw new EngineError(
        'PACKAGE_RESOURCE',
        `Missing package resource: ${directory}.`,
        3,
      );
    return Object.fromEntries(
      walk(io, root, directory, { bundled }).map((path) => [
        path.slice(directory.length + 1),
        io.read(containedPath(root, path)),
      ]),
    );
  }
  if (
    !inspect(io, root, 'skills', 'directory') ||
    io.names(join(root, 'skills')).sort().join('\n') !==
      [...PRODUCT_SKILLS].sort().join('\n')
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
    conventions: tree('conventions'),
    skills: Object.fromEntries(
      PRODUCT_SKILLS.map((name) => [name, tree(`skills/${name}`)]),
    ),
  };
}
function replaceTree(io, root, directory, files, effects) {
  const directories = [];
  const keep = new Set([directory]);
  for (const file of Object.keys(files))
    for (
      let dir = dirname(directory + '/' + file);
      !keep.has(dir);
      dir = dirname(dir)
    )
      keep.add(dir);

  const removed = new Set();
  for (const path of walk(io, root, directory, { directories })) {
    if (Object.hasOwn(files, path.slice(directory.length + 1))) continue;
    removed.add(containedPath(root, path));
    effects.push({ path, action: 'delete', previous: read(io, root, path) });
  }
  for (const path of directories) {
    if (keep.has(path)) continue;
    removed.add(containedPath(root, path));
    effects.push({ path, action: 'delete', directory: true });
  }
  // Inspection stops at the first missing parent, including a retired file.
  const prospective = {
    ...io,
    info: (absolute) => (removed.has(absolute) ? undefined : io.info(absolute)),
    names: (absolute) =>
      io.names(absolute).filter((name) => !removed.has(join(absolute, name))),
  };
  // Establish ownership first for a new skill. On upgrade keep the old
  // version visible until a retry no longer needs to replace support.
  const entry = compare(
    prospective,
    root,
    directory + '/SKILL.md',
    files['SKILL.md'],
  );
  if (entry?.action === 'create') effects.push(entry);
  for (const relative of Object.keys(files).sort()) {
    if (relative === 'SKILL.md') continue;
    const change = compare(
      prospective,
      root,
      directory + '/' + relative,
      files[relative],
    );
    if (change) effects.push(change);
  }
  if (entry?.action === 'update') effects.push(entry);
}
function installedVersion(io, root, id) {
  const path = `.agents/skills/${id}/SKILL.md`;
  if (!inspect(io, root, path, 'file')) return undefined;
  const bytes = read(io, root, path);
  try {
    const fields = frontmatter(decode(bytes, path), path)?.fields;
    if (
      fields?.name === id &&
      fields.metadata?.generatedBy === PACKAGE_NAME &&
      validPackageVersion(fields.metadata.generatorVersion)
    )
      return fields.metadata.generatorVersion;
  } catch (error) {
    if (!(error instanceof EngineError)) throw error;
  }
  return null;
}

function missingSupport(io, root, id, path) {
  try {
    return DISTRIBUTED_SUPPORT[id].some(
      (file) => !inspect(io, root, path + '/' + file, 'file'),
    );
  } catch (error) {
    // The installer can replace obsolete file/directory layouts in owned trees.
    if (error instanceof EngineError && error.code === 'PATH_TYPE') return true;
    throw error;
  }
}

export function inspectSkills(io, root, version) {
  const skills = PRODUCT_SKILLS.map((id) => {
    const path = `.agents/skills/${id}`;
    const exists = inspect(io, root, path, 'directory');
    return {
      id,
      path,
      exists,
      installed: exists && installedVersion(io, root, id),
    };
  });
  const recognized = skills.some(({ installed }) => !!installed);
  for (const skill of skills) {
    const { id, path, exists, installed } = skill;
    if (
      installed === null ||
      (exists &&
        !installed &&
        !recognized &&
        io.names(containedPath(root, path)).length)
    )
      skill.issue = 'SKILL_CONFLICT';
    else if (!installed) skill.issue = 'SKILL_MISSING';
    else if (installed !== version) skill.issue = 'SKILL_OUTDATED';
    else if (missingSupport(io, root, id, path))
      skill.issue = 'SKILL_INCOMPLETE';
  }
  return { skills, recognized };
}

export function install(io, root, resources, state, repair) {
  const effects = [];
  if (!inspect(io, root, CONVENTION_ROOT, 'directory'))
    effects.push({ path: CONVENTION_ROOT, action: 'create', directory: true });
  // Finish initialization before an entrypoint can mark this project as installed.
  const defaults = !state.recognized || repair ? state.defaults : [];
  effects.push(...defaults);
  for (const { id, path, issue } of state.skills)
    if (!repair || issue)
      replaceTree(io, root, path, resources.skills[id], effects);
  return { effects, defaults };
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
    return { path: s.path, ...parsed.header };
  });
}

export function validateDefaultTemplates(conventions) {
  const files = Object.values(DEFAULT_CONVENTIONS);
  uniquePaths(files);
  if (
    !conventions ||
    typeof conventions !== 'object' ||
    Array.isArray(conventions) ||
    Object.keys(conventions).length !== files.length
  )
    throw new EngineError(
      'PACKAGE_RESOURCE',
      'Expected the complete default convention inventory.',
      3,
      'conventions',
    );
  const inputs = files.map((file) => {
    const path = DEFAULT_CONVENTION_ROOT + '/' + file;
    if (
      !Object.hasOwn(conventions, file) ||
      !(conventions[file] instanceof Uint8Array)
    )
      throw new EngineError(
        'PACKAGE_RESOURCE',
        'Missing default convention template.',
        3,
        path,
      );
    return { path, text: decode(conventions[file], path) };
  });
  for (const { path, defaultConvention } of validateConventions(inputs))
    if (
      !Object.hasOwn(DEFAULT_CONVENTIONS, defaultConvention) ||
      path !==
        DEFAULT_CONVENTION_ROOT + '/' + DEFAULT_CONVENTIONS[defaultConvention]
    )
      throw new EngineError(
        'PACKAGE_RESOURCE',
        'Incorrect defaultConvention identity.',
        3,
        path,
      );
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
    validateDefaultTemplates(resources.conventions);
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
    return versions.values().next().value;
  } catch (error) {
    if (error instanceof EngineError) fail(error.message, error.path);
    throw error;
  }
}
