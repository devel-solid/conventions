import { PACKAGE_NAME } from '../helpers/product.mjs';
import { EngineError, portableKey } from '../helpers/paths.mjs';
import { decode, frontmatter } from '../helpers/markdown.mjs';
import { compare } from '../helpers/effects.mjs';
import { validateInputs } from './validate.mjs';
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

export function sync(io, root, inputs = validateInputs(root, io)) {
  const path = 'AGENTS.md';
  const document = render(inputs);
  const change = compare(io, root, path, Buffer.from(document), (previous) => {
    if (!isGenerated(previous))
      throw new EngineError(
        'DOCUMENT_CONFLICT',
        'Root AGENTS.md is not owned by @devel-solid/conventions. Preserve its content outside the generated index before synchronization.',
        2,
        path,
      );
  });
  return change ? [change] : [];
}
