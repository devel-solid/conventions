import {
  triggerList,
  validateConvention,
  validateConventionFilename,
} from './markdown.mjs';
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
  '---\ngeneratedBy: "@devel-solid/agentscli"\n---\n\n# AGENTS.md\n';
export function render(conventions) {
  const outputs = new Map();
  const ordered = [...conventions].sort((a, b) => {
    const left = portableKey(a.path),
      right = portableKey(b.path);
    return left < right ? -1 : left > right ? 1 : 0;
  });
  const entries = ordered.map((input) => {
    const parsed = validateConvention(input.text, input.path);
    validateConventionFilename(parsed.title, input.path);
    const title = parsed.title
      .replace(/\s+/gu, ' ')
      .replace(/[\\`*{}\[\]<>()!_#|~]/gu, '\\$&');
    return `### ${title}\n\nFile: ${codeSpan(input.path)}\n\n${triggerList(parsed.trigger)}`;
  });
  outputs.set(
    'AGENTS.md',
    INDEX_HEADER + (entries.length ? '\n' + entries.join('\n\n') + '\n' : ''),
  );
  return outputs;
}
