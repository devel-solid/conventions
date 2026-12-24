import { basename } from 'node:path/posix';
import {
  EngineError,
  containedPath,
  portableKey,
  inspect,
  decode,
  validateInputs,
  planIndex,
  PACKAGE_NAME,
  frontmatter,
  validPackageVersion,
  prepareProject,
  createReadView,
} from '@devel-solid/conventions-utils';
import { validateProductResources } from './resources.mjs';

const skillGuidance = {
  SKILL_CONFLICT:
    'Skill ownership is ambiguous. Preserve or move this tree before running pnpm exec conventions install.',
  SKILL_MISSING: 'Missing product skill. Run pnpm exec conventions install.',
  SKILL_INCOMPLETE: 'Missing skill support. Run pnpm exec conventions install.',
  SKILL_OUTDATED:
    'Skill version differs from the running package. Run pnpm exec conventions install.',
};

function lockfileFindings(io, root, report, productSkills) {
  const path = 'skills-lock.json';
  if (!inspect(io, root, path, 'file')) return;
  const bytes = io.read(containedPath(root, path));
  let skills;
  try {
    skills = JSON.parse(decode(bytes, path))?.skills;
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof EngineError))
      throw error;
  }
  if (!skills || typeof skills !== 'object' || Array.isArray(skills)) {
    report(
      'LOCKFILE_INVALID',
      path,
      'Check the JSON and the skills registration map.',
    );
    return;
  }
  for (const id of productSkills)
    if (Object.hasOwn(skills, id))
      report(
        'SKILL_LOCKED',
        path,
        `Remove the ${id} registration from skills.sh management. Use only pnpm exec conventions install for this skill.`,
        'warning',
      );
}

export function conventionInputs(io, root, report) {
  const inputs = validateInputs(root, io, { collectErrors: true });
  for (const { error, path } of inputs) {
    if (!error) continue;
    if (!(error instanceof EngineError) || error.exitCode !== 2) throw error;
    report?.(
      error.code,
      path,
      `${error.message} Correct the convention and check again.`,
    );
  }
  return inputs;
}

function installedEntry(io, root, id) {
  const path = `.agents/skills/${id}/SKILL.md`;
  if (!inspect(io, root, path, 'file')) return undefined;
  const bytes = io.read(containedPath(root, path));
  try {
    const fields = frontmatter(decode(bytes, path), path)?.fields;
    if (
      fields?.name === id &&
      fields.metadata?.generatedBy === PACKAGE_NAME &&
      validPackageVersion(fields.metadata.generatorVersion)
    )
      return { path, bytes, version: fields.metadata.generatorVersion };
  } catch (error) {
    if (!(error instanceof EngineError)) throw error;
  }
  return null;
}

function missingSupport(io, root, files, path) {
  try {
    return Object.keys(files).some(
      (file) => !inspect(io, root, path + '/' + file, 'file'),
    );
  } catch (error) {
    // The installer can replace obsolete file/directory layouts in owned trees.
    if (error instanceof EngineError && error.code === 'PATH_TYPE') return true;
    throw error;
  }
}

function inspectSkills(io, root, { version, skills: support }, install) {
  const retired = install
    ? installedEntry(io, root, 'conventions-build')
    : undefined;
  const skills = Object.keys(support).map((id) => {
    const path = `.agents/skills/${id}`;
    const exists = inspect(io, root, path, 'directory');
    return {
      id,
      path,
      exists,
      installed: exists && installedEntry(io, root, id),
      issues: [],
    };
  });
  const recognized = !!retired || skills.some(({ installed }) => !!installed);
  for (const { id, path, exists, installed, issues } of skills) {
    if (
      installed === null ||
      (exists &&
        !installed &&
        !recognized &&
        io.names(containedPath(root, path)).length)
    )
      issues.push('SKILL_CONFLICT');
    else if (!installed) issues.push('SKILL_MISSING');
    else {
      if (installed.version !== version) issues.push('SKILL_OUTDATED');
      if (missingSupport(io, root, support[id], path))
        issues.push('SKILL_INCOMPLETE');
    }
  }
  return { skills, recognized, retired };
}

export function inspectProject(repoRoot, dependencies, options) {
  const { io, root } = prepareProject(repoRoot, dependencies.io);
  const { resources } = dependencies;
  validateProductResources(resources);
  return { io, root, resources, initial: assess(io, root, resources, options) };
}

export function assess(adapter, root, resources, { install = false } = {}) {
  const io = createReadView(adapter);
  const diagnostics = [];
  const report = (code, path, message, severity = 'error') =>
    diagnostics.push({ code, path, message, severity });
  const state = inspectSkills(io, root, resources.inventory, install);
  const hasConflict = (skill) => skill.issues.includes('SKILL_CONFLICT');
  for (const { issues, path } of state.skills.toSorted(
    (a, b) => Number(hasConflict(b)) - Number(hasConflict(a)),
  ))
    for (const issue of issues)
      report(
        issue,
        path,
        skillGuidance[issue],
        issue === 'SKILL_OUTDATED' ? 'warning' : 'error',
      );

  const inputs = conventionInputs(io, root, report);
  const defaults = [];
  for (const { id, path: destination } of resources.inventory.defaults) {
    if (inputs.some((input) => input.defaultConvention === id)) continue;
    const path = 'conventions/' + destination,
      file = basename(path);
    const conflict = inputs.find(
      (input) => portableKey(basename(input.path)) === portableKey(file),
    );
    if (inspect(io, root, path) || conflict) {
      report(
        'DEFAULT_CONFLICT',
        conflict?.path ?? path,
        `Cannot create ${path}. Another resource uses this filename. Resolve the conflict before repair.`,
      );
    } else {
      report(
        'DEFAULT_MISSING',
        path,
        `Missing default ${id}. Run pnpm exec conventions doctor --fix.`,
        'warning',
      );
      defaults.push({
        path,
        action: 'create',
        content: resources.conventions[file],
      });
    }
  }

  const { status, effects: index } = planIndex(io, root, inputs);
  if (status === 'protected') {
    report(
      'DOCUMENT_CONFLICT',
      'AGENTS.md',
      'Preserve handwritten or foreign instructions and resolve ownership before synchronizing.',
      'warning',
    );
  } else if (status === 'missing' || status === 'stale') {
    report(
      status === 'stale' ? 'INDEX_STALE' : 'INDEX_MISSING',
      'AGENTS.md',
      'Run pnpm exec conventions doctor --fix to synchronize the index.',
      'warning',
    );
  }
  lockfileFindings(io, root, report, Object.keys(resources.skills));
  const blocked = state.skills.some(hasConflict);
  return { ...state, diagnostics, defaults, index, blocked };
}

export function healthResult(
  result,
  { diagnostics },
  { projected = false, installed = false } = {},
) {
  result.diagnostics = diagnostics;
  const status = diagnostics.some((item) => item.severity === 'error')
    ? 2
    : diagnostics.length
      ? 1
      : 0;
  result.health = { exitCode: status, projected };
  const exitCode = installed ? 0 : status;
  result.ok = exitCode === 0;
  return { exitCode, result };
}
