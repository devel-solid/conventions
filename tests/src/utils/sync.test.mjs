import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from './memory.mjs';
import {
  run,
  blocked,
  validationModes,
  assertFiles,
  convention,
  render,
  bytes,
  reviewFixture,
} from '../operations.mjs';
import { validateConvention } from '../../../src/utils/validate.mjs';
import { isGenerated, INDEX_HEADER } from '../../../src/utils/sync.mjs';
import { parseMarkdown } from '../../../src/utils/markdown.mjs';

test('only rules under the public root enter the index, including new topics', async () => {
  const path = 'conventions/rules/billing/invoice-dates.md';
  const state = memory({
    'notes/testing.md': convention(),
    'conventions/unrelated.md': 'Not a rule.',
  });
  await run(state);
  assert.doesNotMatch(state.text('AGENTS.md'), /File:/);
  state.put(path, convention('Invoice dates'));
  await run(state);
  assert.ok(state.text('AGENTS.md').includes(`File: \`${path}\``));
  assert.doesNotMatch(state.text('AGENTS.md'), /Testing/);
  assert.equal(state.text('notes/testing.md'), convention());

  const moved = 'conventions/rules/accounting/invoice-dates.md';
  state.put(moved, state.text(path));
  state.io.unlink(join(state.root, path));
  await run(state);
  assert.deepEqual(state.text('AGENTS.md').match(/^File: .*$/gmu), [
    `File: \`${moved}\``,
  ]);
});

test('Unix paths preserve literal components during discovery and rendering', async () => {
  const paths = ['reports:daily', 'releases.', 'a\\b'].map(
    (dir, i) => `conventions/rules/${dir}/testing-${i}.md`,
  );
  const state = memory(
    Object.fromEntries(
      paths.map((path, i) => [path, convention(`Testing ${i}`)]),
    ),
  );
  await run(state);
  const index = state.text('AGENTS.md');
  for (const path of paths) assert.ok(index.includes(path), path);
});

test('sync detects an index changed immediately after replacement', async () => {
  const fs = memory({ 'conventions/rules/testing/testing.md': convention() });
  const rename = fs.io.rename;
  fs.io.rename = (from, to) => {
    rename(from, to);
    fs.put('AGENTS.md', 'concurrent edit');
  };
  const response = await run(fs, 'sync', {}, 3);
  assert.equal(response.diagnostics[0].code, 'INDEX_CHANGED');
  assert.equal(response.changes[0].status, 'completed');
  assert.equal(fs.text('AGENTS.md'), 'concurrent edit');
});

test('generation preserves a non-Latin title, trigger, file path and body', async () => {
  const title = '\u958b\u767a\u898f\u7d04';
  const trigger = '\u958b\u767a\u6642\u306b\u8aad\u3080\u3002';
  const body = `\n# ${title}\n\n\u898f\u7d04\u3092\u5b88\u308b\u3002\n`;
  const source = `---\ntrigger:\n  - ${trigger}\n---\n${body}`;
  const path = `conventions/rules/testing/${title}.md`;
  const fs = memory({ [path]: source });
  await run(fs);
  assert.equal(fs.text(path), source);
  assert.equal(
    fs.text('AGENTS.md'),
    `${INDEX_HEADER}\n### ${title}\n\nFile: \`${path}\`\n\n- ${trigger}\n`,
  );
  assert.equal((await run(fs)).changes.length, 0);
});

test('first sync generates an empty index and sync indexes a first authored convention', async () => {
  const fs = memory();
  await run(fs);
  assert.equal(fs.text('AGENTS.md'), INDEX_HEADER);
  fs.put('conventions/rules/testing/testing.md', convention());
  await run(fs, 'sync');
  assert.match(fs.text('AGENTS.md'), /Testing/);
});

test('manual root AGENTS blocks only sync while invalid authored input also blocks validation', async () => {
  for (const files of [
    { 'AGENTS.md': '# Handwritten\n' },
    {
      'conventions/rules/testing/testing.md': convention().replace(
        'trigger:',
        'unknown: true\ntrigger:',
      ),
    },
  ]) {
    const fs = memory(files);

    for (const [cmd, opt] of [
      ['validate'],
      ['sync'],
      ['sync', { check: true }],
    ]) {
      await run(fs, cmd, opt, cmd === 'validate' && files['AGENTS.md'] ? 0 : 2);
      assertFiles(fs, files);
    }
  }
});

test('authored edits and deletions update only the index and are never recreated', async () => {
  const path = 'conventions/rules/nested/testing.md';
  const fs = memory({ [path]: convention() });
  await run(fs);
  const edited = bytes(
    convention('Testing', 'Read before changing tests.') +
      '\nAuthor keeps  trailing spaces.  \n',
  );
  fs.put(path, edited);
  let before = fs.writes.length;
  await run(fs, 'validate');
  await run(fs, 'sync', { check: true }, 1);
  assert.equal(fs.writes.length, before);
  await run(fs, 'sync');
  assert.match(fs.text('AGENTS.md'), /Read before changing tests/);
  assert.deepEqual(fs.io.read(join(fs.root, path)), edited);
  fs.nodes.delete(join(fs.root, path));
  before = fs.writes.length;
  await run(fs, 'sync', { check: true }, 1);
  assert.equal(fs.writes.length, before);
  await run(fs);
  assert.equal(fs.text('AGENTS.md'), INDEX_HEADER);
  assert.equal(fs.nodes.has(join(fs.root, path)), false);
  assert.equal((await run(fs, 'sync')).changes.length, 0);
  assert.equal((await run(fs)).changes.length, 0);
});

test('root ownership requires exact structural generatedBy frontmatter', async () => {
  for (const root of [
    '# Handwritten\n',
    '---\ngeneratedBy: "@example/other"\n---\n# AGENTS.md\n',
    '---\ngeneratedBy: another-generator\n---\n# Other output\n',
    '---\ngeneratedBy: ["@devel-solid/conventions"]\n---\n',
    '---\ngeneratedBy: "@devel-solid/conventions"\ngeneratedBy: "@devel-solid/conventions"\n---\n',
    '---\ngeneratedBy: "@devel-solid/conventions"\nextra: true\n---\n',
    '---\ngeneratedBy: &source "@devel-solid/conventions"\nother: *source\n---\n',
    '---\ngeneratedBy: !!str "@devel-solid/conventions"\n---\n',
    '---\ngeneratedBy: "@devel-solid/conventions"\n',
    new Uint8Array([0xff]),
  ]) {
    assert.equal(
      isGenerated(typeof root === 'string' ? bytes(root) : root),
      false,
    );
    const fs = memory({ 'AGENTS.md': root });

    for (const mode of [{}, { dryRun: true }, { check: true }])
      await blocked(fs, 'sync', 'DOCUMENT_CONFLICT', mode);
  }
  const owned =
    "---\r\ngeneratedBy: '@devel-solid/conventions'\r\n---\r\nChanged body.\r\n";
  assert.equal(isGenerated(bytes(owned)), true);
  const fs = memory({ 'AGENTS.md': owned });
  await run(fs);
  assert.equal(fs.text('AGENTS.md'), INDEX_HEADER);
});

test('index sync reflects an authored split while preserving both replacement documents', async () => {
  const old = 'conventions/rules/testing/testing.md';
  const fs = memory({ [old]: convention() });
  await run(fs);
  fs.nodes.delete(join(fs.root, old));
  const replacements = {
    'conventions/rules/testing/fixture-independence.md': convention(
      'Fixture independence',
      'Read when changing fixtures.',
    ),
    'conventions/rules/testing/fixed-test-clocks.md': convention(
      'Fixed test clocks',
      'Read when testing elapsed time.',
    ),
  };
  for (const [path, content] of Object.entries(replacements))
    fs.put(path, content);

  const { changes } = await run(fs, 'sync', { dryRun: true });
  assert.deepEqual(
    changes.map((c) => c.path),
    ['AGENTS.md'],
  );
  await run(fs);
  assert.doesNotMatch(fs.text('AGENTS.md'), /### Testing\n/);
  assert.match(
    fs.text('AGENTS.md'),
    /### Fixture independence\n[\s\S]*- Read when changing fixtures\./,
  );
  assert.match(
    fs.text('AGENTS.md'),
    /### Fixed test clocks\n[\s\S]*- Read when testing elapsed time\./,
  );
  for (const [path, content] of Object.entries(replacements))
    assert.equal(fs.text(path), content);
  await run(fs, 'sync', { check: true });
});

test('index bytes are fixed, sorted, escaped and independent of source order', () => {
  const inputs = [
    {
      path: 'conventions/rules/z pasta (dados)/seguranca-dados.md',
      text: convention(
        'Segurança [dados]',
        '"Consultar ao manipular\\r\\ndados **sensíveis**."',
      ),
    },
    {
      path: 'conventions/rules/qa/testes.md',
      text: convention('Testes', 'consultar ao criar ou alterar testes.'),
    },
  ];
  const expected =
    '---\ngeneratedBy: "@devel-solid/conventions"\n---\n\n# AGENTS.md\n\n' +
    '### Testes\n\nFile: `conventions/rules/qa/testes.md`\n\n- consultar ao criar ou alterar testes.\n\n' +
    '### Segurança \\[dados\\]\n\nFile: `conventions/rules/z pasta (dados)/seguranca-dados.md`\n\n- Consultar ao manipular dados **sensíveis**.\n';
  assert.equal(render(inputs), expected);
  assert.equal(render([...inputs].reverse()), expected);
  assert.equal(render([]), INDEX_HEADER);
});

test('index blocks preserve trigger order and raw paths containing Markdown delimiters', () => {
  const path = 'conventions/rules/team `[notes]/testing.md';
  const triggers = [
    'Read when writing\r\n tests **carefully**.',
    'Read when reviewing [test results](README.md#results).',
  ];
  const text = `---\ntrigger: ${JSON.stringify(triggers)}\n---\n# Testing\n`;
  const output = render([{ path, text }]);
  assert.equal(
    output,
    `${INDEX_HEADER}\n### Testing\n\nFile: \`\`${path}\`\`\n\n- Read when writing tests **carefully**.\n- Read when reviewing [test results](README.md#results).\n`,
  );
  const nodes = parseMarkdown(output).children;
  const file = nodes.find(
    (node) => node.type === 'paragraph' && node.children[0]?.value === 'File: ',
  );
  assert.equal(file.children[1].type, 'inlineCode');
  assert.equal(file.children[1].value, path);
  const list = nodes.find((node) => node.type === 'list');
  assert.equal(list.children.length, 2);
});

test('block-like trigger prefixes stay inline within one bullet per item', () => {
  const triggers = [
    '# A heading-shaped condition',
    '- A nested-list-shaped condition',
    '1. An ordered-list-shaped condition',
    '[ref]: https://example.org/guide',
    '```javascript',
    '~~~markdown',
    '---',
    '> A quotation-shaped condition',
    '<div>A block-shaped condition</div>',
    '**Inline** `code` and [a link](README.md) remain Markdown.',
    'Read about the literal `<!-- comment -->`.',
    '___',
    '_ _ _',
    'The final condition remains visible.',
  ];
  const output = render([
    {
      path: 'conventions/rules/qa/testing.md',
      text: `---\ntrigger: ${JSON.stringify(triggers)}\n---\n# Testing\n`,
    },
  ]);
  const nodes = parseMarkdown(output).children;
  const lists = nodes.filter((node) => node.type === 'list');
  assert.equal(lists.length, 1);
  assert.equal(lists[0].children.length, triggers.length);
  for (const item of lists[0].children) {
    assert.equal(item.children.length, 1);
    assert.equal(item.children[0].type, 'paragraph');
  }
  const inline = lists[0].children[9].children[0].children;
  assert.ok(inline.some((node) => node.type === 'strong'));
  assert.ok(inline.some((node) => node.type === 'inlineCode'));
  assert.ok(inline.some((node) => node.type === 'link'));
  assert.equal(
    lists[0].children.at(-1).children[0].children[0].value,
    triggers.at(-1),
  );
});

test('multiline setext convention titles occupy one index line', () => {
  const document = render([
    {
      path: 'conventions/rules/qa/testing-policy.md',
      text: '---\ntrigger:\n  - Read before testing.\n---\n\nTesting\npolicy\n======\n\nKeep useful rules.\n',
    },
  ]);
  assert.equal(
    document,
    '---\ngeneratedBy: "@devel-solid/conventions"\n---\n\n# AGENTS.md\n\n### Testing policy\n\nFile: `conventions/rules/qa/testing-policy.md`\n\n- Read before testing.\n',
  );
});

const { path, hash, document, marked, identity } = reviewFixture();
const indexFor = (text) => render([{ path, text }]);

test('identity and receipt fields leave the generated index unchanged', () => {
  const combined = document(identity + `reviewedHash: '${hash}'\n`);
  assert.equal(indexFor(combined), indexFor(document()));
  assert.equal(
    validateConvention(combined, path).defaultConvention,
    'conventions-cli',
  );
});

test('recording review metadata does not alter the generated index or authored bytes', async () => {
  const initial = document().replaceAll('\n', '\r\n');
  const reviewed = '\uFEFF' + marked.replaceAll('\n', '\r\n');
  assert.equal(indexFor(document()), indexFor(marked));
  const state = memory({ [path]: initial });
  await run(state);
  const index = state.text('AGENTS.md');
  state.put(path, reviewed);
  const before = state.writes.length;
  for (const [command, mode] of validationModes())
    assert.deepEqual((await run(state, command, mode)).changes, []);
  assert.equal(state.writes.length, before);
  assert.equal(state.text('AGENTS.md'), index);
  assertFiles(state, { [path]: reviewed });
});

test('standalone checks preserve skill metadata and never inspect unrelated trees', async () => {
  const files = {
    '.agents/skills/.tool-target': 'codex\n',
    '.agents/skills/tool-metadata.bin': new Uint8Array([0, 255, 13, 10]),
  };
  const state = memory({
    ...files,
    '.agents/skills/third-party/private': 'unreadable',
  });
  for (const method of ['info', 'read', 'names']) {
    const original = state.io[method];
    state.io[method] = (path) => {
      assert.ok(!path.includes('/third-party'));
      return original(path);
    };
  }
  await run(state, 'validate');
  await run(state, 'sync', { check: true }, 1);
  await run(state, 'sync');
  await run(state, 'sync', { check: true });
  state.put(
    'conventions/rules/testing/testing.md',
    convention() + '[private](../../../.agents/skills/third-party/private)',
  );
  await blocked(state, 'validate', 'RESOURCE_LINK');
  assertFiles(state, files);
});
