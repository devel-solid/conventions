import { basename, dirname, join } from 'node:path/posix';
import {
  CONVENTION_ROOT,
  createReadView,
  containedPath,
  inspect,
  walk,
  read,
  compare,
  applyEffects,
  planIndex,
} from '@devel-solid/conventions-utils';
import { assess, conventionInputs, healthResult } from './health.mjs';

function retireTree(io, root, entry, effects) {
  const directory = dirname(entry.path);
  const directories = [];
  for (const path of walk(io, root, directory, { directories }))
    if (path !== entry.path)
      effects.push({ path, action: 'delete', previous: read(io, root, path) });
  for (const path of directories)
    if (path !== directory)
      effects.push({ path, action: 'delete', directory: true });
  // Keep the verified entry until all support is gone so a retry can prove ownership.
  effects.push(
    { path: entry.path, action: 'delete', previous: entry.bytes },
    { path: directory, action: 'delete', directory: true },
  );
}

function replaceTree(io, root, { path: directory, issues }, files, effects) {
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
  const prospective = removed.size
    ? createReadView({
        read: io.read,
        info: (absolute) =>
          removed.has(absolute) ? undefined : io.info(absolute),
        names: (absolute) =>
          io
            .names(absolute)
            .filter((name) => !removed.has(join(absolute, name))),
      })
    : io;
  // Keep a missing file or outdated version visible until a retry no longer
  // needs to replace existing files. Create new support only after ownership.
  const entry = compare(
    prospective,
    root,
    directory + '/SKILL.md',
    files['SKILL.md'],
  );
  const creates = [];
  for (const relative of Object.keys(files).sort()) {
    if (relative === 'SKILL.md') continue;
    const change = compare(
      prospective,
      root,
      directory + '/' + relative,
      files[relative],
    );
    if (change?.action === 'create') creates.push(change);
    else if (change) effects.push(change);
  }
  const upgrading = issues.includes('SKILL_OUTDATED');
  if (entry && !upgrading) effects.push(entry);
  effects.push(...creates);
  if (entry && upgrading) effects.push(entry);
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

export function applyInstallation(
  { io, root, resources, initial },
  result,
  { dryRun = false, repair = false },
) {
  const effects = [];
  const current = createReadView(io);
  if (!inspect(current, root, CONVENTION_ROOT, 'directory'))
    effects.push({ path: CONVENTION_ROOT, action: 'create', directory: true });
  // Finish initialization before an entrypoint can mark this project as installed.
  const defaults = !initial.recognized || repair ? initial.defaults : [];
  effects.push(...defaults);
  for (const skill of initial.skills)
    if (!repair || skill.issues.length)
      replaceTree(current, root, skill, resources.skills[skill.id], effects);
  if (!repair && initial.retired)
    retireTree(current, root, initial.retired, effects);
  if (defaults.length) {
    const view = projected(io, root, defaults);
    const inputs = conventionInputs(view, root);
    effects.push(...planIndex(view, root, inputs).effects);
  } else effects.push(...initial.index);
  const { exitCode, changes, diagnostics } = applyEffects(io, root, effects, {
    dryRun,
  });
  result.changes = changes;
  if (exitCode) {
    result.ok = false;
    result.diagnostics = diagnostics.map((item) => ({
      ...item,
      severity: 'error',
    }));
    return { exitCode, result };
  }

  if (repair && dryRun) result.initialDiagnostics = initial.diagnostics;
  const final = assess(
    dryRun ? projected(io, root, effects) : io,
    root,
    resources,
  );
  return healthResult(result, final, { projected: dryRun, installed: !repair });
}
