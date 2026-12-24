import { basename, dirname } from 'node:path/posix';
import { EngineError, portableKey, uniquePaths } from './paths.mjs';
import { CONVENTION_ROOT } from './product.mjs';
import { createDisk, createReadView, read, walk } from './io.mjs';
import {
  activeNodes,
  decode,
  exactKeys,
  frontmatter,
  normalizeText,
  parseMarkdown,
} from './markdown.mjs';
import { validateResourceLinks } from './links.mjs';
function structure(text, path) {
  const tree = parseMarkdown(text);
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
  return { title: inlineText(headings[0]).trim(), tree };
}
export function validConventionPath(path) {
  return dirname(dirname(path)) === CONVENTION_ROOT && path.endsWith('.md');
}
export function validateConventionFilename(title, path) {
  const stem = title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/gu, '')
    .normalize('NFC');
  if (!stem)
    throw new EngineError(
      'SOURCE_FILENAME',
      `${path}: H1 ${JSON.stringify(title)} cannot form a filename. Use a title containing letters or numbers.`,
      2,
      path,
    );
  const expected = `${stem}.md`;
  if (basename(path) !== expected)
    throw new EngineError(
      'SOURCE_FILENAME',
      `${path}: Expected filename ${expected} for H1 ${JSON.stringify(title)}.`,
      2,
      path,
    );
}
export function validateConvention(input, path) {
  const { title, trigger, body, defaultConvention } = parseConvention(
    frontmatter(input, path),
    path,
  );
  return { title, trigger, body, defaultConvention };
}
function parseConvention(header, path) {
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
    ['reviewedHash', 'defaultConvention'],
    path,
  );
  const { defaultConvention } = header.fields;
  if (
    Object.hasOwn(header.fields, 'defaultConvention') &&
    (typeof defaultConvention !== 'string' || !defaultConvention.trim())
  )
    throw new EngineError(
      'SOURCE_DEFAULT_CONVENTION',
      `${path}: defaultConvention must be a nonempty string.`,
      2,
      path,
    );
  if (!Array.isArray(header.fields.trigger) || !header.fields.trigger.length)
    throw new EngineError(
      'SOURCE_TRIGGER',
      `${path}: trigger must be a nonempty list of nonempty texts. Convert a single trigger to a YAML list, for example:\ntrigger:\n  - Read when changing tests.`,
      2,
      path,
    );
  const triggers = header.fields.trigger.map((item, index) => {
    if (typeof item !== 'string' || !item.trim())
      throw new EngineError(
        'SOURCE_TRIGGER',
        `${path}: trigger item ${index + 1} must be nonempty text.`,
        2,
        path,
      );
    const text = normalizeText(item)
      .trim()
      .replace(/\s*\n\s*/gu, ' ');
    const inline = parseMarkdown('Discovery: ' + text);
    let bullet = '- ' + text;
    let rendered = parseMarkdown(bullet);
    const first = rendered.children[0];
    // Escape leading block markers without disturbing ordinary inline syntax.
    if (
      first?.type !== 'list' ||
      first.children[0]?.children[0]?.type !== 'paragraph'
    ) {
      const escaped = /^\d{1,9}[.)](?:\s|$)/u.test(text)
        ? text.replace(/^(\d{1,9})([.)])/u, '$1\\$2')
        : text.replace(/^([#_*+>~`\[<-])/u, '\\$1');
      bullet = '- ' + escaped;
      rendered = parseMarkdown(bullet);
    }
    if (
      [inline, rendered].some((tree) =>
        activeNodes(tree).some(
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
    return { inline, bullet };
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
  return {
    ...structure(header.body, path),
    triggers,
    defaultConvention,
    reviewedHash: header.fields.reviewedHash,
    trigger: header.fields.trigger,
    body: header.body,
  };
}
export function validateConventions(conventions) {
  return validateCollection(
    conventions.map((c) => c.path),
    (_, index) => conventions[index].text,
  );
}
function validateCollection(paths, load, collectErrors = false) {
  uniquePaths(paths);
  const filenameKey = (path) => portableKey(basename(path));
  const filenames = Map.groupBy(paths, filenameKey);
  const opts = {
    kind: 'convention',
    conventions: new Set(paths.map(portableKey)),
  };
  const entries = paths.map((path, index) => {
    let header;
    try {
      header = frontmatter(load(path, index), path);
      const matches = filenames.get(filenameKey(path));
      if (matches.length > 1)
        throw new EngineError(
          'DUPLICATE_CONVENTION_FILENAME',
          `Convention filenames must be unique across topics. Check ${matches.join(', ')}.`,
          2,
          path,
        );
      if (!validConventionPath(path))
        throw new EngineError(
          'SOURCE_PATH',
          `${path}: Expected ${CONVENTION_ROOT}/<topic>/<name>.md with exactly one topic directory.`,
          2,
          path,
        );
      const { tree, triggers, ...parsed } = parseConvention(header, path);
      validateConventionFilename(parsed.title, path);
      validateResourceLinks(tree, path, opts);
      // Leading block markers can change active links in the rendered list.
      for (const { inline } of triggers)
        validateResourceLinks(inline, 'AGENTS.md', opts);
      const bullets = triggers.map(({ bullet }) => bullet).join('\n');
      validateResourceLinks(bullets, 'AGENTS.md', opts);
      return { ...parsed, bullets, path };
    } catch (error) {
      if (!collectErrors) throw error;
      // An invalid agreement can still claim a default and prevent its recreation.
      const id = header?.fields.defaultConvention;
      return {
        path,
        error,
        defaultConvention: typeof id === 'string' ? id : undefined,
      };
    }
  });
  const claims = Map.groupBy(entries, (entry) => entry.defaultConvention);
  for (const [id, group] of claims) {
    if (!id?.trim() || group.length === 1) continue;
    const locations = group.map((entry) => entry.path).join(', ');
    for (const entry of group) {
      const error = new EngineError(
        'DUPLICATE_DEFAULT_CONVENTION',
        `Each defaultConvention must be unique. Check ${locations}.`,
        2,
        entry.path,
      );
      if (!collectErrors) throw error;
      entry.error ??= error;
    }
  }
  return entries;
}
function byPortablePath(a, b) {
  const left = portableKey(a),
    right = portableKey(b);
  return left < right ? -1 : left > right ? 1 : 0;
}
export function validateInputs(
  root,
  io = createDisk(),
  { collectErrors } = {},
) {
  // Selection uses raw path order. Validation uses portable index order.
  const view = createReadView(io);
  const paths = walk(view, root, CONVENTION_ROOT)
    .filter((path) => portableKey(path).endsWith('.md'))
    .sort(collectErrors ? undefined : byPortablePath);
  return validateCollection(
    paths,
    (path) => decode(read(view, root, path), path),
    collectErrors,
  );
}
