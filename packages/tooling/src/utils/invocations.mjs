import assert from 'node:assert/strict';
import { commandGroups, findCommand } from './commands.mjs';
import { dependency } from './manifests.mjs';

function checkTooling(args, at) {
  const [group, operation, extra] = args.trim().split(/\s+/u, 3);
  if (group === '--help' && !operation) return;
  if (operation === '--help' && !extra && commandGroups().includes(group))
    return;
  const command = ['tooling', group, operation].filter(Boolean).join(' ');
  assert(
    findCommand(group, operation),
    at + ' calls invalid command ' + command,
  );
}

export function checkInvocation(
  text,
  at,
  root,
  workspace,
  { rootScript = false } = {},
) {
  assert(
    !/(?:\bnode(?:js)?\s|\bpackages\/[^/\s]+\/|(?:^|\s)(?:\.\.?\/)?scripts\/.*\.mjs\b)/mu.test(
      text,
    ),
    at + ' must use a public command',
  );
  function checkExecutable(pkg, name, args) {
    if (
      name !== 'tooling' &&
      pkg &&
      !workspace.has(name) &&
      dependency(pkg, name)
    )
      return;
    const exposed = [...workspace.values()].some(
      (owner) =>
        pkg &&
        dependency(pkg, owner.name) &&
        Object.hasOwn(owner.bin ?? {}, name),
    );
    assert(exposed, at + ' calls unknown executable ' + name);
    if (name === 'tooling') checkTooling(args, at);
  }
  // Read arguments without consuming another pnpm call on the same line.
  for (const [, options, action, name, args] of text.matchAll(
    /\bpnpm[ \t]+([^\n;&|]*?)\b(run|exec)[ \t]+([\w:-]+)(?=([^\n;&|)]*))/gu,
  )) {
    const target = options.match(/(?:^|\s)--filter(?:\s+|=)(\S+)/u)?.[1];
    const pkg = target ? workspace.get(target) : root;
    if (action === 'exec') {
      checkExecutable(pkg, name, args);
      continue;
    }
    const recursive = /(?:^|\s)(?:-r|--recursive)(?:\s|$)/u.test(options);
    const selected = recursive
      ? [...workspace.values()].filter(
          (member) =>
            member.name !== root.name && (!target || member.name === target),
        )
      : [pkg];
    assert(
      selected.some((member) => member?.scripts?.[name]?.trim()),
      at + ' calls unknown script ' + name,
    );
  }
  // Root scripts call binaries directly. Publisher examples also name tooling on its own.
  for (const [, name, args] of text.matchAll(
    /(?:^|[;&|])\s*([\w-]+)([^\n;&|]*)/gmu,
  )) {
    if (name !== 'pnpm' && (rootScript || /^tooling(?:-|$)/u.test(name)))
      checkExecutable(root, name, args);
  }
}
