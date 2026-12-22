import { EngineError, portableKey, uniquePaths } from '../helpers/paths.mjs';
import { CONVENTION_ROOT } from '../helpers/product.mjs';
import { disk, read, walk } from '../helpers/io.mjs';
import {
  activeNodes,
  decode,
  exactKeys,
  frontmatter,
  normalizeText,
  parseMarkdown,
} from '../helpers/markdown.mjs';
import { validateResourceLinks } from '../helpers/links.mjs';
const inlineTrigger = (text) =>
  normalizeText(text)
    .trim()
    .replace(/\s*\n\s*/gu, ' ');
function triggerList(items) {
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
    tree,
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
export function validateConvention(input, path) {
  const { title, trigger, body } = parseConvention(input, path);
  return { title, trigger, body };
}
function parseConvention(input, path) {
  const header = frontmatter(input, path);
  if (!header) {
    throw new EngineError(
      'SOURCE_TRIGGER',
      `${path}: Expected leading YAML frontmatter with a nonempty trigger list.`,
      2,
      path,
    );
  }
  exactKeys(header.fields, ['trigger'], ['reviewedHash'], path);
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
  if (
    Object.hasOwn(header.fields, 'reviewedHash') &&
    (typeof header.fields.reviewedHash !== 'string' ||
      !/^[0-9a-f]{64}$/u.test(header.fields.reviewedHash))
  )
    throw new EngineError(
      'SOURCE_REVIEW_METADATA',
      path +
        ': reviewedHash must be 64 lowercase SHA-256 hexadecimal characters.',
      2,
      path,
    );
  const parsed = structure(header.body, path);
  return {
    title: parsed.title,
    tree: parsed.tree,
    reviewedHash: header.fields.reviewedHash,
    trigger: header.fields.trigger,
    body: parsed.text,
  };
}
export function validateConventions(conventions) {
  const conventionPaths = new Set(conventions.map((c) => portableKey(c.path)));
  const inputs = [];
  const seenConventions = new Set();
  for (const c of conventions) {
    const { tree, ...parsed } = parseConvention(c.text, c.path);
    validateConventionFilename(parsed.title, c.path);
    const opts = {
      kind: 'convention',
      conventions: conventionPaths,
    };
    validateResourceLinks(parsed.body, c.path, { ...opts, tree });
    // Keep inspecting active syntax in the authored inline text as well as the
    // rendered list, whose leading block markers may have been escaped.
    for (const item of parsed.trigger)
      validateResourceLinks(
        'Discovery: ' + inlineTrigger(item),
        'AGENTS.md',
        opts,
      );
    const bullets = triggerList(parsed.trigger);
    inputs.push({ ...parsed, bullets, path: c.path });
    validateResourceLinks(bullets, 'AGENTS.md', opts);
    const key = portableKey(c.path);
    if (seenConventions.has(key))
      throw new EngineError(
        'RESOURCE_COLLISION',
        'Duplicate convention ' + key + '.',
        2,
        c.path,
      );
    seenConventions.add(key);
  }
  return inputs;
}
const compareKeys = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export function validateInputs(root, io = disk) {
  const conventions = walk(io, root, CONVENTION_ROOT)
    .filter((path) => path.endsWith('.md'))
    .sort((a, b) => compareKeys(portableKey(a), portableKey(b)))
    .map((path) => ({
      path,
      text: decode(read(io, root, path), path),
    }));
  uniquePaths(conventions.map((c) => c.path));
  return validateConventions(conventions);
}
