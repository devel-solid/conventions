import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { EngineError, parseYaml, exactKeys } from './contracts.mjs';
export const normalizeText = (text) => text.replace(/\r\n?/gu, '\n');
export const inlineTrigger = (text) =>
  normalizeText(text)
    .trim()
    .replace(/\s*\n\s*/gu, ' ');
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
export function triggerList(items) {
  return items
    .map((item) => {
      const text = inlineTrigger(item);
      const tree = parseMarkdown('- ' + text);
      // A trigger is inline content in one bullet. Neutralize a leading block
      // marker without escaping ordinary links, emphasis or inline code.
      const first = tree.children[0];
      const paragraph =
        first?.type === 'list' &&
        first.children[0]?.children[0]?.type === 'paragraph';
      let inline = text;
      if (!paragraph) {
        inline = /^\d{1,9}[.)](?:\s|$)/u.test(text)
          ? text.replace(/^(\d{1,9})([.)])/u, '$1\\$2')
          : text.replace(/^([#_*+>~`\[<-])/u, '\\$1');
      }
      return '- ' + inline;
    })
    .join('\n');
}
function structure(input, path) {
  const text = normalizeText(input),
    tree = parseMarkdown(text);
  const headings = [];
  function visit(node) {
    if (
      node.type === 'code' ||
      node.type === 'inlineCode' ||
      node.type === 'blockquote'
    )
      return;
    if (node.type === 'heading' && node.depth === 1) headings.push(node);
    for (const child of node.children ?? []) visit(child);
  }
  visit(tree);
  if (headings.length !== 1)
    throw new EngineError(
      'SOURCE_H1',
      `${path}:1: Expected exactly one H1 outside examples.`,
      2,
      path,
    );
  function inlineText(node) {
    return (
      node.value ??
      (node.children ?? []).map((child) => inlineText(child)).join('')
    );
  }
  const title = inlineText(headings[0]).trim();
  return {
    text,
    title,
  };
}
export function validateConventionFilename(title, path) {
  const basename = title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/gu, '')
    .normalize('NFC');
  if (!basename)
    throw new EngineError(
      'SOURCE_FILENAME',
      `${path}: H1 ${JSON.stringify(title)} cannot form a filename. Use a title containing letters or numbers.`,
      2,
      path,
    );
  const expected = `${basename}.md`;
  if (path.slice(path.lastIndexOf('/') + 1) !== expected)
    throw new EngineError(
      'SOURCE_FILENAME',
      `${path}: Expected filename ${expected} for H1 ${JSON.stringify(title)}.`,
      2,
      path,
    );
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
export function activeNodes(text) {
  const result = [];
  function visit(node) {
    if (['code', 'inlineCode'].includes(node.type)) return;
    result.push(node);
    for (const child of node.children ?? []) visit(child);
  }
  visit(parseMarkdown(text));
  return result;
}
export function validateConvention(input, path) {
  const header = frontmatter(input, path);
  if (!header) {
    throw new EngineError(
      'SOURCE_TRIGGER',
      `${path}: Expected leading YAML frontmatter with a nonempty trigger list.`,
      2,
      path,
    );
  }
  exactKeys(
    header.fields,
    ['trigger'],
    ['reviewedHash', 'reviewPolicyVersion'],
    path,
  );
  if (!Array.isArray(header.fields.trigger) || !header.fields.trigger.length)
    throw new EngineError(
      'SOURCE_TRIGGER',
      `${path}: trigger must be a nonempty list of nonempty texts. Convert a single trigger to a YAML list, for example:\ntrigger:\n  - Read when changing tests.`,
      2,
      path,
    );
  header.fields.trigger.forEach((item, index) => {
    if (typeof item !== 'string' || !item.trim())
      throw new EngineError(
        'SOURCE_TRIGGER',
        `${path}: trigger item ${index + 1} must be nonempty text.`,
        2,
        path,
      );
    if (
      ['Discovery: ' + inlineTrigger(item), triggerList([item])].some((text) =>
        activeNodes(text).some(
          (node) => node.type === 'html' && /<!--/u.test(node.value),
        ),
      )
    )
      throw new EngineError(
        'SOURCE_TRIGGER',
        `${path}: trigger item ${index + 1} cannot contain HTML comments.`,
        2,
        path,
      );
  });
  for (const [field, pattern, description] of [
    [
      'reviewedHash',
      /^[0-9a-f]{64}$/u,
      '64 lowercase SHA-256 hexadecimal characters',
    ],
    [
      'reviewPolicyVersion',
      /^[1-9][0-9]*$/u,
      'a positive canonical decimal string',
    ],
  ]) {
    if (
      Object.hasOwn(header.fields, field) &&
      (typeof header.fields[field] !== 'string' ||
        !pattern.test(header.fields[field]))
    )
      throw new EngineError(
        'SOURCE_REVIEW_METADATA',
        `${path}: ${field} must be ${description}.`,
        2,
        path,
      );
  }
  const parsed = structure(header.body, path);
  return {
    title: parsed.title,
    trigger: header.fields.trigger,
    body: parsed.text,
  };
}
