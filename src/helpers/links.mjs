import { posix } from 'node:path';
import { EngineError, portableKey } from './paths.mjs';
import { activeNodes, parseMarkdown } from './markdown.mjs';
const fail = (code, message, path) => {
  throw new EngineError(code, message, 2, path);
};
function decodedLink(raw, base) {
  let value;
  try {
    value = decodeURIComponent(raw);
  } catch {
    fail('RESOURCE_LINK', 'Malformed link escaping.', base);
  }
  if (/%[\da-f]{2}/iu.test(value))
    fail('RESOURCE_LINK', 'Ambiguous repeated URL encoding.', base);
  return value;
}

function linkTarget(raw, base, portable = true) {
  const key = (value) => (portable ? portableKey(value) : value);
  if (typeof raw !== 'string' || !raw || raw.startsWith('#')) return undefined;
  // Validate the complete URL, but split literal URL delimiters before decoding
  // the path: %23 names a literal # character, not a fragment boundary.
  decodedLink(raw, base);
  let value = decodedLink(raw.split(/[?#]/u)[0], base);
  if (/^skill:\/\//iu.test(value))
    return key('skills/' + value.slice('skill://'.length));
  if (/^[a-z][a-z0-9+.-]*:/iu.test(value)) {
    if (/^https?:/iu.test(value)) {
      try {
        // Encoded path delimiters have already been decoded above. Re-escape
        // them for URL parsing so they remain part of the remote pathname.
        const url = new URL(
          value
            .replaceAll('\\', '%5C')
            .replaceAll('#', '%23')
            .replaceAll('?', '%3F'),
        );
        return key(decodeURIComponent(url.pathname).replace(/^\//u, ''));
      } catch {
        return undefined;
      }
    }
    if (!/^(file|skill):/iu.test(value)) return undefined;
    value = value.replace(/^[a-z]+:\/\//iu, '');
  }
  return key(
    posix.normalize(
      value.startsWith('/')
        ? value.slice(1)
        : posix.join(posix.dirname(base), value),
    ),
  );
}

// Both kinds of resource use executable fences. Only skills include inline
// commands and command-shaped paragraphs in their workflows.
function workflowSources(tree, kind) {
  const executable =
    /^(?:sh|shell|bash|zsh|fish|console|js|javascript|mjs|cjs|ts|typescript|python|py)$/iu;
  const command =
    /^\s*(?:\$\s+)?(?:node|npm|npx|pnpm|yarn|bun|deno|python(?:3)?|bash|sh|zsh|fish)(?=\s|$)/u;
  const sources = [];
  function visit(node) {
    if (node.type === 'code' && executable.test(node.lang))
      sources.push(node.value);
    if (
      kind === 'skill' &&
      (node.type === 'inlineCode' || node.type === 'text')
    ) {
      sources.push(
        ...node.value.split('\n').filter((line) => command.test(line)),
      );
    }
    for (const child of node.children ?? []) visit(child);
  }
  visit(tree);
  return sources;
}
export function validateResourceLinks(
  text,
  path,
  { kind, ownRoot, ownFiles, conventions = [], skillRoots = [], tree } = {},
) {
  const own = ownRoot && portableKey(ownRoot);
  const conventionTargets =
    conventions instanceof Set
      ? conventions
      : new Set(conventions.map(portableKey));
  const roots = skillRoots.map(portableKey);
  function prohibited(target) {
    if (!target) return false;
    const ownConvention = kind === 'convention' && target === portableKey(path);
    if (
      !ownConvention &&
      (conventionTargets.has(target) ||
        /(?:^|\/)\.conventions(?:\/|$)/u.test(target))
    )
      return true;
    if (/(?:^|\/)(?:\.agents\/skills|skills)\/*$/u.test(target)) return true;
    const explicit = [
      ...target.matchAll(/(?:^|\/)(?:\.agents\/skills|skills)\/([^/]+)/gu),
    ];
    if (
      explicit.some(
        (m) => kind !== 'skill' || !own || m[1] !== own.split('/').at(-1),
      )
    )
      return true;
    return roots.some(
      (root) =>
        (target === root || target.startsWith(root + '/')) &&
        !(kind === 'skill' && own === root),
    );
  }
  const definitions = new Map();
  const document = tree ?? parseMarkdown(text);
  const nodes = activeNodes(text, document);
  for (const n of nodes)
    if (n.type === 'definition')
      definitions.set(n.identifier.toLowerCase(), n.url);
  const targets = [];
  for (const n of nodes) {
    if (['link', 'image', 'definition'].includes(n.type)) targets.push(n.url);
    if (['linkReference', 'imageReference'].includes(n.type))
      targets.push(definitions.get(n.identifier.toLowerCase()));
    if (n.type === 'html') {
      const html = n.value.replace(/<!--[\s\S]*?-->/gu, '');
      for (const tag of html.matchAll(
        /<[A-Za-z][\w:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>/gu,
      ))
        for (const m of tag[0].matchAll(
          /\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/giu,
        )) {
          const raw = m[1] ?? m[2] ?? m[3];
          targets.push(
            raw.replace(
              /&(?:#[xX][\da-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]*);?/gu,
              (entity) => {
                const nodes = parseMarkdown(entity).children;
                return nodes[0]?.children?.[0]?.type === 'text'
                  ? nodes[0].children[0].value
                  : entity;
              },
            ),
          );
        }
    }
  }
  for (const target of targets) {
    if (
      kind === 'skill' &&
      typeof target === 'string' &&
      /^file:/iu.test(decodedLink(target, path).trimStart())
    )
      fail(
        'RESOURCE_LINK',
        `File URI links are forbidden in skills: ${target}. Use relative bundled support links.`,
        path,
      );
    if (prohibited(linkTarget(target, path)))
      fail(
        'RESOURCE_LINK',
        `Direct cross-resource link is forbidden: ${target}. Use resource identity and project discovery.`,
        path,
      );
    if (
      ownRoot &&
      ownFiles &&
      target &&
      !/^(?:[a-z][a-z0-9+.-]*:|#)/iu.test(target)
    ) {
      const rawPath = decodedLink(target.split(/[?#]/u)[0], path);
      const directory = /\/$|(?:^|\/)\.{1,2}$/u.test(rawPath);
      const resolved = linkTarget(target, path, false)?.replace(/\/$/u, '');
      if (
        resolved &&
        (portableKey(resolved) === own ||
          portableKey(resolved).startsWith(own + '/'))
      ) {
        const relative = resolved.slice(ownRoot.length + 1);
        const present =
          resolved === ownRoot ||
          (resolved.startsWith(ownRoot + '/') &&
            ((!directory && Object.hasOwn(ownFiles, relative)) ||
              Object.keys(ownFiles).some((file) =>
                file.startsWith(relative + '/'),
              )));
        if (!present)
          fail(
            'RESOURCE_SUPPORT',
            `Missing bundled support target: ${target}.`,
            path,
          );
      }
    }
  }
  if (kind === 'skill' || (kind === 'convention' && path !== 'AGENTS.md')) {
    const candidates =
      workflowSources(document, kind)
        .join('\n')
        .replace(/<!--[\s\S]*?-->/gu, '')
        .match(
          /(?:\.?\.?\/|\/)?(?:(?:\.agents\/skills|\.conventions)(?:\/[^\s`<>"')]+)?(?=[\s`<>"')]|$)|\.\.\/[^\s`<>"')]+|(?:https?|skill|file):\/\/[^\s`<>"')]+)/giu,
        ) ?? [];
    for (const target of candidates)
      if (prohibited(linkTarget(target, path)))
        fail(
          'RESOURCE_PATH',
          `Fixed cross-resource workflow path is forbidden: ${target}.`,
          path,
        );
  }
}
