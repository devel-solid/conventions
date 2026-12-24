import { basename, dirname } from 'node:path/posix';
import {
  DEFAULT_CONVENTION_ROOT,
  DEFAULT_CONVENTIONS,
  PRODUCT_SKILLS,
} from '../helpers/product.mjs';
import { EngineError, containedPath, portableKey } from '../helpers/paths.mjs';
import { inspect, read } from '../helpers/io.mjs';
import { decode } from '../helpers/markdown.mjs';
import { applyEffects } from '../helpers/effects.mjs';
import {
  inspectSkills,
  install,
  loadResources,
  validateProductResources,
} from './install.mjs';
import { validateInputs } from './validate.mjs';
import { isGenerated, sync } from './sync.mjs';

const skillGuidance = {
  SKILL_CONFLICT:
    'Skill ownership is ambiguous. Preserve or move this tree before running conventions install.',
  SKILL_MISSING: 'Missing product skill. Run conventions install.',
  SKILL_INCOMPLETE: 'Missing skill support. Run conventions install.',
  SKILL_OUTDATED:
    'Skill version differs from the running package. Run conventions install.',
};

function lockfileFindings(io, root, report) {
  const path = 'skills-lock.json';
  if (!inspect(io, root, path, 'file')) return;
  const bytes = read(io, root, path);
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
  for (const id of PRODUCT_SKILLS)
    if (Object.hasOwn(skills, id))
      report(
        'SKILL_LOCKED',
        path,
        `Remove the ${id} registration from skills.sh management. Use only conventions install for this skill.`,
        'warning',
      );
}

function conventionInputs(io, root, report) {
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

function indexPlan(io, root, inputs, report) {
  const path = 'AGENTS.md';
  const existing = inspect(io, root, path, 'file');
  let index = [];
  if (existing && !isGenerated(read(io, root, path))) {
    report?.(
      'DOCUMENT_CONFLICT',
      path,
      'Preserve handwritten or foreign instructions and resolve ownership before synchronizing.',
      'warning',
    );
  } else if (!inputs.some((input) => input.error)) {
    index = sync(io, root, inputs);
    if (index.length)
      report?.(
        existing ? 'INDEX_STALE' : 'INDEX_MISSING',
        path,
        'Run conventions doctor --fix to synchronize the index.',
        'warning',
      );
  }
  return index;
}

function assess(io, root, resources, version) {
  const diagnostics = [];
  const report = (code, path, message, severity = 'error') =>
    diagnostics.push({ code, path, message, severity });
  const state = inspectSkills(io, root, version);
  for (const { issue, path } of state.skills.toSorted(
    (a, b) =>
      Number(b.issue === 'SKILL_CONFLICT') -
      Number(a.issue === 'SKILL_CONFLICT'),
  ))
    if (issue)
      report(
        issue,
        path,
        skillGuidance[issue],
        issue === 'SKILL_OUTDATED' ? 'warning' : 'error',
      );

  const inputs = conventionInputs(io, root, report);
  const defaults = [];
  for (const [id, file] of Object.entries(DEFAULT_CONVENTIONS)) {
    if (inputs.some((input) => input.defaultConvention === id)) continue;
    const path = DEFAULT_CONVENTION_ROOT + '/' + file;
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
        `Missing default ${id}. Run conventions doctor --fix.`,
        'warning',
      );
      defaults.push({
        path,
        action: 'create',
        content: resources.conventions[file],
      });
    }
  }

  const index = indexPlan(io, root, inputs, report);
  lockfileFindings(io, root, report);
  return { ...state, diagnostics, defaults, index };
}

// Read pending effects through the same project checks used after application.
function projected(io, root, effects) {
  const entries = new Map();
  const children = new Map();
  function set(path, node) {
    entries.set(path, node);
    const parent = dirname(path);
    if (!children.has(parent)) children.set(parent, new Map());
    children.get(parent).set(basename(path), node);
  }
  for (const effect of effects) {
    const path = containedPath(root, effect.path);
    if (effect.action === 'delete') {
      set(path, undefined);
      continue;
    }
    // Never inspect descendants of a file being replaced by a directory.
    const parents = [];
    for (let parent = dirname(path); parent !== root; parent = dirname(parent))
      parents.push(parent);
    for (const parent of parents.reverse()) {
      if (entries.get(parent)) continue;
      const created =
        entries.has(parent) ||
        entries.get(dirname(parent))?.created ||
        !io.info(parent);
      set(parent, { kind: 'directory', created });
    }
    set(
      path,
      effect.directory
        ? { kind: 'directory', created: true }
        : { kind: 'file', nlink: 1, content: effect.content },
    );
  }
  return {
    info: (path) => (entries.has(path) ? entries.get(path) : io.info(path)),
    read: (path) => entries.get(path)?.content ?? io.read(path),
    names(path) {
      if (!children.has(path) && !entries.has(path)) return io.names(path);
      const names = new Set(entries.get(path)?.created ? [] : io.names(path));
      for (const [name, node] of children.get(path) ?? [])
        if (node) names.add(name);
        else names.delete(name);
      return [...names];
    },
  };
}

export function projectOperation(
  io,
  root,
  command,
  options,
  result,
  resources = loadResources(),
) {
  const version = validateProductResources(resources);
  const check = (view) => assess(view, root, resources, version);
  const initial = check(io);
  const repair = command === 'doctor' && options.fix;
  const blocked = initial.skills.some(
    (skill) => skill.issue === 'SKILL_CONFLICT',
  );
  let final = initial;
  if ((command === 'install' || repair) && !blocked) {
    const { effects, defaults } = install(io, root, resources, initial, repair);
    if (defaults.length) {
      const view = projected(io, root, defaults);
      const inputs = conventionInputs(view, root);
      effects.push(...indexPlan(view, root, inputs));
    } else effects.push(...initial.index);
    const { exitCode, changes, diagnostics } = applyEffects(
      io,
      root,
      effects,
      options,
    );
    result.changes = changes;
    if (exitCode) {
      result.ok = false;
      result.diagnostics = diagnostics.map((item) => ({
        ...item,
        severity: 'error',
      }));
      return { exitCode, result };
    }
    if (repair && options.dryRun)
      result.initialDiagnostics = initial.diagnostics;
    final = check(options.dryRun ? projected(io, root, effects) : io);
  }
  result.diagnostics = final.diagnostics;
  const status = final.diagnostics.some((item) => item.severity === 'error')
    ? 2
    : final.diagnostics.length
      ? 1
      : 0;
  result.health = {
    exitCode: status,
    projected: Boolean(options.dryRun && !blocked),
  };
  const exitCode = command === 'install' && !blocked ? 0 : status;
  result.ok = exitCode === 0;
  return { exitCode, result };
}
