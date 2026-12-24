const commands = {
  ci: {
    confirm: () => import('../commands/ci/confirm.mjs'),
    inspect: () => import('../commands/ci/inspect.mjs'),
    plan: () => import('../commands/ci/plan.mjs'),
    prepare: () => import('../commands/ci/prepare.mjs'),
    upload: () => import('../commands/ci/upload.mjs'),
    verify: () => import('../commands/ci/verify.mjs'),
    version: () => import('../commands/ci/version.mjs'),
  },
  publish: {
    'check-merge': () => import('../commands/publish/check-merge.mjs'),
    'check-version': () => import('../commands/publish/check-version.mjs'),
    cleanup: () => import('../commands/publish/cleanup.mjs'),
    host: () => import('../commands/publish/host.mjs'),
    prepare: () => import('../commands/publish/prepare.mjs'),
    start: () => import('../commands/publish/start.mjs'),
    verify: () => import('../commands/publish/verify.mjs'),
    versions: () => import('../commands/publish/versions.mjs'),
    watch: () => import('../commands/publish/watch.mjs'),
  },
  repository: {
    check: () => import('../commands/repository/check.mjs'),
  },
};

export function commandGroups() {
  return Object.keys(commands);
}

export function commandNames(group) {
  return Object.hasOwn(commands, group) ? Object.keys(commands[group]) : [];
}

export function findCommand(group, operation) {
  if (
    Object.hasOwn(commands, group) &&
    Object.hasOwn(commands[group], operation)
  )
    return commands[group][operation];
}
