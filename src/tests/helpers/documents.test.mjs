import {
  validateConvention,
  validateConventions,
  validateConventionFilename,
} from '../../commands/validate.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { frontmatter, decode, parseMarkdown } from '../../helpers/markdown.mjs';
import {
  EngineError,
  relativePath,
  uniquePaths,
} from '../../helpers/paths.mjs';
import { validateSkill } from '../../helpers/resources.mjs';
import { validateSkills } from '../../commands/install.mjs';
import { INDEX_HEADER } from '../../commands/sync.mjs';
import { render, bytes, convention, skill } from './operations.mjs';
test('generic YAML rejects duplicate keys, aliases and explicit tags', () => {
  for (const text of [
    '[]',
    'a: 1\na: 2',
    'a: &a {b: 1}\nb: *a',
    'a: !!str text',
  ])
    assert.throws(() => frontmatter('---\n' + text + '\n---\n', 'test'));
});
test('triggers require a nonempty list of nonempty texts and preserve item order', () => {
  const parse = (trigger) =>
    validateConvention(
      `---\ntrigger: ${JSON.stringify(trigger)}\n---\n# Testing\n`,
      'testing.md',
    );
  const triggers = [
    'Read when writing tests.',
    'Read when reviewing failures.',
  ];
  for (const items of [triggers, [triggers[0]]])
    assert.deepEqual(parse(items).trigger, items);
  for (const trigger of [
    'Read when writing tests.',
    '',
    null,
    1,
    true,
    {},
    [],
    [''],
    ['  \r\n '],
    [triggers[0], null],
    [triggers[0], 1],
    [triggers[0], true],
    [triggers[0], {}],
    [triggers[0], ['Nested list.']],
  ])
    assert.throws(
      () => parse(trigger),
      { code: 'SOURCE_TRIGGER', path: 'testing.md' },
      JSON.stringify(trigger),
    );
});

test('relative paths reject escapes, control characters and aliases', () => {
  for (const path of [
    '',
    '/outside',
    '../escape',
    'a/../b',
    'a//b',
    './a',
    'a\nb',
    'a\0b',
  ])
    assert.throws(() => relativePath(path));
  for (const paths of [
    ['A.md', 'a.md'],
    ['a', 'a/b'],
    ['e\u0301.md', 'é.md'],
  ])
    assert.throws(() => uniquePaths(paths));
});
test('conventions require trigger and exactly one live H1; examples remain literal', () => {
  const text =
    convention() + '\n```md\n# Example\ntrigger: literal example\n```\n';
  assert.equal(validateConvention(text, 'testing.md').title, 'Testing');
  for (const text of [
    convention().replace('trigger:', 'unknown: true\ntrigger:'),
    convention().replace('Read before testing.', ''),
    convention() + '\n# Second\n',
    '# Testing\n',
  ])
    assert.throws(() => validateConvention(text, 'testing.md'));
  assert.throws(() => decode(new Uint8Array([0xff]), 'invalid'));
  const missing = '# Testing\n\nKeep useful rules.\n';
  assert.throws(
    () => validateConvention(missing, 'testing.md'),
    (error) =>
      error instanceof EngineError &&
      error.code === 'SOURCE_TRIGGER' &&
      /Expected leading YAML frontmatter/.test(error.message),
  );
  assert.deepEqual(
    validateConvention(
      `---\ntrigger:\n  - Current metadata.\n---\n${missing}`,
      'testing.md',
    ).trigger,
    ['Current metadata.'],
  );
});
test('convention filenames normalize Unicode titles without limiting their language', () => {
  for (const [title, basename] of [
    ['Regras \u00c1geis!', 'regras-ageis'],
    ['Regras A\u0301geis!', 'regras-ageis'],
    [
      '\u039a\u0391\u039d\u038c\u039d\u0395\u03a3 \uff11\uff12',
      '\u03ba\u03b1\u03bd\u03bf\u03bd\u03b5\u03c2-12',
    ],
    ['\u958b\u767a\u898f\u7d04', '\u958b\u767a\u898f\u7d04'],
    ['\ud55c\uae00 \uaddc\uce59', '\ud55c\uae00-\uaddc\uce59'],
  ]) {
    validateConventionFilename(title, `${basename}.md`);
    assert.throws(
      () => validateConventionFilename(title, 'different.md'),
      /Expected filename/,
    );
  }
  assert.throws(
    () => validateConventionFilename('!!!', 'empty.md'),
    /containing letters or numbers/,
  );
});

test('skill frontmatter validates required fields and keeps ordinary metadata and support', () => {
  const files = {
    'SKILL.md': skill('review', 'metadata:\n  owner: team\n'),
    'references/options.yml': bytes(
      'An ordinary support file, without a schema.\n',
    ),
  };
  const parsed = validateSkill(files, 'skills/review');
  assert.equal(parsed.name, 'review');
  assert.deepEqual(parsed.header.fields.metadata, { owner: 'team' });
  for (const files of [
    {},
    { 'SKILL.md': bytes('# Missing frontmatter\n') },
    { 'SKILL.md': bytes('---\nname: review\n---\n') },
    { 'SKILL.md': bytes('---\nname: review\ndescription: ""\n---\n') },
    { 'SKILL.md': bytes('---\nname: [review]\ndescription: Review.\n---\n') },
  ])
    assert.throws(() => validateSkill(files, 'skills/review'));
});

test('skill compatibility accepts 1 to 500 Unicode characters when present', () => {
  function validate(value) {
    const entry = skill('review', `compatibility: ${JSON.stringify(value)}\n`);
    return validateSkill({ 'SKILL.md': entry }, 'skills/review').header.fields
      .compatibility;
  }
  for (const value of ['x', 'Requires a CLI.', '𐐀'.repeat(500)])
    assert.equal(validate(value), value);
  for (const value of ['', '   ', 'x'.repeat(501), null, ['CLI']])
    assert.throws(() => validate(value), { code: 'SKILL_FRONTMATTER' });
});

test('standard skill frontmatter rejects extension keys and non-string optional fields', () => {
  for (const extra of [
    'unknown: true\n',
    'license: {name: MIT}\n',
    'allowed-tools: [Bash]\n',
    'metadata: {owner: [team]}\n',
    'metadata: []\n',
    'metadata: null\n',
  ])
    assert.throws(() =>
      validateSkill({ 'SKILL.md': skill('review', extra) }, 'skills/review'),
    );
});

function review(body, id = 'review') {
  return {
    id,
    source: 'local',
    path: '.agents/skills/' + id,
    files: {
      'SKILL.md': bytes(Buffer.from(skill(id)).toString() + body),
      'references/note.md': bytes('Own support.'),
    },
  };
}
test('supported links reject cross-resource references, HTML, encoded aliases, and skill command paths', () => {
  const check = (body) =>
    validateConventions([
      { path: 'conventions/rules/qa/testing.md', text: convention() + body },
      { path: 'conventions/rules/qa/other.md', text: convention('Other') },
    ]);
  for (const link of [
    '[rule](other.md)',
    '[rule][x]\n\n[x]: other.md',
    '<a href="other.md">rule</a>',
    '![rule](%6fther.md)',
    '[skill](../../../.agents/skills/review/SKILL.md)',
    '[directory](/conventions/rules/)',
    '[directory](https://example.org/team/conventions/rules)',
    '[directory](https://example.org/team/conventions/rules/team/)',
    '[skills](/.agents/skills)',
    '[skills](https://example.org/team/skills/)',
  ])
    assert.throws(() => check(link), /cross-resource/);
  check(
    '[own](#testing) [self](testing.md) [ordinary](../../../README.md) [report](https://example.org/conventions-report)\n\n```md\n[example](other.md)\n```\n',
  );
  assert.throws(
    () =>
      validateSkills([review('node .agents/skills/other/scripts/run.mjs\n')]),
    /cross-resource/,
  );
  validateSkills([
    review(
      '[own](.) [support](references/note.md) [directory](references/) [report](https://example.org/conventions-report)\n',
    ),
  ]);
});
test('skill resource aliases reject local paths, remote URLs, HTML entities, case and suffixes', () => {
  const other = review('', 'other');
  for (const text of [
    '```sh\nnode .agents/skills/other/scripts/check.mjs\n```\n',
    'node .AGENTS/SKILLS/OTHER/scripts/check.mjs\n',
    '[Other](https://example.org/team/blob/main/skills/other/SKILL.md?raw=1#start)',
    '[Other](https://example.org/team/tree/main/skills/%6Fther/references/rule.md)',
    '[Other](https://example.org/team/tree/main/skills/other/)',
    '<a title=">" href="../&#111;ther/SKILL.md">Other</a>',
    '[Other](skill://other)',
    '[Rule](https://example.org/team/blob/main/conventions/rules/qa/testing.md)',
    '[Directory](https://example.org/team/conventions/rules/team/)',
    '[Skills](/.agents/skills)',
    '[Skills](https://example.org/team/skills/)',
  ])
    assert.throws(
      () => validateSkills([review(text), other]),
      /cross-resource|Fixed/,
    );
  validateSkills([
    review(
      '[Own](references/note.md) [Ordinary](https://example.org/guide)\n<!-- <a href="../other/SKILL.md">Example</a> -->\n',
    ),
    other,
  ]);
  assert.throws(
    () =>
      uniquePaths([
        'skills/review/Scripts/a.mjs',
        'skills/review/scripts/b.mjs',
      ]),
    /alias/,
  );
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
