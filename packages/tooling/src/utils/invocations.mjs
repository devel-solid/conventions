import assert from 'node:assert/strict';
import { dependency } from './manifests.mjs';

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
  function checkExecutable(pkg, name) {
    if (pkg && !workspace.has(name) && dependency(pkg, name)) return;
    const exposed = [...workspace.values()].some(
      (owner) =>
        pkg &&
        dependency(pkg, owner.name) &&
        Object.hasOwn(owner.bin ?? {}, name),
    );
    assert(exposed, at + ' calls unknown executable ' + name);
  }
  for (const [, options, action, name] of text.matchAll(
    /\bpnpm\s+([^\n;&|]*?)\b(run|exec)\s+([\w:-]+)/gu,
  )) {
    const target = options.match(/(?:^|\s)--filter(?:\s+|=)(\S+)/u)?.[1];
    const pkg = target ? workspace.get(target) : root;
    if (action === 'exec') {
      checkExecutable(pkg, name);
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
  // Root scripts also invoke dependency binaries directly, without pnpm exec.
  if (rootScript) {
    for (const [, name] of text.matchAll(/(?:^|[;&|])\s*([\w-]+)/gmu)) {
      if (name !== 'pnpm') checkExecutable(root, name);
    }
  }
}
