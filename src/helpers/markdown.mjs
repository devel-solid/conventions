import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { parseDocument, visit, isAlias } from 'yaml';
import { EngineError } from './paths.mjs';
function parseYaml(text, path) {
  const document = parseDocument(text, {
    uniqueKeys: true,
    strict: true,
    prettyErrors: false,
  });
  if (document.errors.length || document.warnings.length)
    throw new EngineError(
      'YAML',
      `Invalid YAML (${(document.errors[0] ?? document.warnings[0]).code}).`,
      2,
      path,
    );
  visit(document, (_key, node) => {
    if (isAlias(node) || node?.tag)
      throw new EngineError(
        'YAML',
        'YAML aliases and explicit tags are not supported.',
        2,
        path,
      );
  });
  let value;
  try {
    value = document.toJS({ maxAliasCount: 0 });
  } catch {
    throw new EngineError('YAML', 'YAML aliases are not supported.', 2, path);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new EngineError('YAML_FIELDS', 'Expected a YAML mapping.', 2, path);
  return value;
}
export function exactKeys(value, required, optional = [], path) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    required.some((key) => !Object.hasOwn(value, key)) ||
    Object.keys(value).some((key) => ![...required, ...optional].includes(key))
  )
    throw new EngineError(
      'FIELDS',
      `Expected fields: ${required.join(', ')}${optional.length ? `; optional: ${optional.join(', ')}` : ''}.`,
      2,
      path,
    );
}
export const normalizeText = (text) => text.replace(/\r\n?/gu, '\n');
export function decode(bytes, path) {
  try {
    return normalizeText(
      new TextDecoder('utf-8', {
        fatal: true,
      }).decode(bytes),
    );
  } catch {
    throw new EngineError('SOURCE_UTF8', `Invalid UTF-8: ${path}.`, 2, path);
  }
}
export function parseMarkdown(text) {
  return unified().use(remarkParse).parse(text);
}
export function frontmatter(input, path) {
  const text = normalizeText(input);
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/u.exec(text);
  if (!match) return undefined;
  return {
    fields: parseYaml(match[1], path),
    body: text.slice(match[0].length),
  };
}
export function activeNodes(text, tree = parseMarkdown(text)) {
  const result = [];
  function visit(node) {
    if (['code', 'inlineCode'].includes(node.type)) return;
    result.push(node);
    for (const child of node.children ?? []) visit(child);
  }
  visit(tree);
  return result;
}
