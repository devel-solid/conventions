import { PACKAGE_NAME } from './product.mjs';
import { validateResources } from './content.mjs';
import { portableKey } from './paths.mjs';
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
  return renderParsed(validateResources({ conventions }));
}
export function renderParsed(conventions) {
  const outputs = new Map();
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
  outputs.set(
    'AGENTS.md',
    INDEX_HEADER + (entries.length ? '\n' + entries.join('\n\n') + '\n' : ''),
  );
  return outputs;
}
