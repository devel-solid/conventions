import { PACKAGE_NAME } from './product.mjs';
import { containedPath, portableKey } from './paths.mjs';
import { decode, frontmatter } from './markdown.mjs';
import { inspect } from './io.mjs';
export function isGenerated(content) {
  try {
    const header = frontmatter(decode(content, 'AGENTS.md'), 'AGENTS.md');
    return (
      !!header &&
      Object.keys(header.fields).length === 1 &&
      header.fields.generatedBy === PACKAGE_NAME
    );
  } catch {
    return false;
  }
}
function codeSpan(path) {
  const longest = Math.max(
    0,
    ...(path.match(/`+/gu) ?? []).map((run) => run.length),
  );
  const fence = '`'.repeat(longest + 1);
  const padding = /^`|`$/u.test(path) ? ' ' : '';
  return fence + padding + path + padding + fence;
}
export const INDEX_HEADER =
  '---\ngeneratedBy: ' +
  JSON.stringify(PACKAGE_NAME) +
  '\n---\n\n# AGENTS.md\n';
export function render(conventions) {
  const ordered = [...conventions].sort((a, b) => {
    const left = portableKey(a.path),
      right = portableKey(b.path);
    return left < right ? -1 : left > right ? 1 : 0;
  });
  const entries = ordered.map((input) => {
    const title = input.title
      .replace(/\s+/gu, ' ')
      .replace(/[\\`*{}\[\]<>()!_#|~]/gu, '\\$&');
    return `### ${title}\n\nFile: ${codeSpan(input.path)}\n\n${input.bullets}`;
  });
  return (
    INDEX_HEADER + (entries.length ? '\n' + entries.join('\n\n') + '\n' : '')
  );
}

export function planIndex(io, root, inputs) {
  const path = 'AGENTS.md';
  const exists = inspect(io, root, path, 'file');
  const previous = exists ? io.read(containedPath(root, path)) : undefined;
  if (exists && !isGenerated(previous))
    return { status: 'protected', effects: [] };
  if (inputs.some((input) => input.error))
    return { status: 'invalid', effects: [] };
  const content = Buffer.from(render(inputs));
  if (exists && content.equals(previous))
    return { status: 'current', effects: [] };
  return {
    status: exists ? 'stale' : 'missing',
    effects: [
      { path, action: exists ? 'update' : 'create', content, previous },
    ],
  };
}
