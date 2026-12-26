import assert from 'node:assert/strict';
import test from 'node:test';
import { memory } from './memory.mjs';
import { run, blocked, bytes, convention, skill } from '../operations.mjs';
import { validateConventions } from '../../../src/utils/validate.mjs';
import { validateSkills } from '../../../src/utils/resource-metadata.mjs';

function sample(body, support = {}, root = '.agents/skills/sample') {
  return {
    id: 'sample',
    source: 'local',
    path: root,
    files: {
      'SKILL.md': bytes(
        '---\nname: sample\ndescription: Review a sample.\n---\n# Sample\n\n' +
          body,
      ),
      ...support,
    },
  };
}
const validate = (skill) => validateSkills([skill]);

function check(body, support, error) {
  const run = () => validate(sample(body, support));
  if (error) assert.throws(run, error, body);
  else assert.doesNotThrow(run, body);
}
const invalid = { code: 'RESOURCE_LINK' };
const missing = { code: 'RESOURCE_SUPPORT' };
const linkTo = (path) => `[Support](${path})`;

test('links and commands cannot depend on the rules root, topics or specific rules', () => {
  for (const target of [
    '/conventions/rules',
    'conventions/rules/',
    'conventions/rules?ref=main',
    'conventions%2Frules%2Ftesting%2Ftesting.md',
    '../../../conventions/rules/testing/',
    'conventions/rules/testing/testing.md',
    './CONVENTIONS%2FRULES/testing/testing.md',
    'https://example.org/project/conventions/rules/testing/testing.md',
  ]) {
    check(linkTo(target), {}, invalid);
    check(`node check.mjs ${target}`, {}, { code: 'RESOURCE_PATH' });
    check(`\`${target}\``);
  }
  check(linkTo('https://example.org/conventions/ruleset'));
  check('node check.mjs myconventions/rules/testing/testing.md');
  check('node check.mjs conventions/ruleset/testing/testing.md');
  const path = 'conventions/rules/skills/format.md';
  const text = '---\ntrigger: [Read when writing skills.]\n---\n# Format\n';
  validateConventions([{ path, text: text + '[Self](format.md)' }]);
  assert.throws(
    () =>
      validateConventions([
        {
          path,
          text:
            text + '\`\`\`sh\ncat conventions/rules/testing/testing.md\n\`\`\`',
        },
      ]),
    { code: 'RESOURCE_PATH', path },
  );
});

test('literal negative paths remain data while executable workflow examples reject foreign paths', () => {
  const foreign = '.agents/skills/other/scripts/check.mjs';
  for (const body of [
    `The example path is ${foreign}; it is not a command.`,
    `Do not use \`${foreign}\`.`,
    `\`\`\`text\nnode ${foreign}\n\`\`\``,
    `\`\`\`markdown\n[Invalid](../other/SKILL.md)\n\`\`\``,
    `> \`\`\`text\n> node ${foreign}\n> \`\`\``,
  ])
    check(body);
  for (const body of [
    `node ${foreign}`,
    'node .agents%2Fskills%2Fother%2Fscripts%2Fcheck.mjs',
    `> node ${foreign}`,
    `Run \`node ${foreign}\` before writing.`,
    `\`\`\`sh\nnode ${foreign}\n\`\`\``,
    `\`\`\`console\n$ node ${foreign}\n\`\`\``,
    `\`\`\`shell\nnode .AGENTS/SKILLS/OTHER/scripts/check.mjs\n\`\`\``,
    `\`\`\`javascript\nspawn('node', ['${foreign}']);\n\`\`\``,
    `\`\`\`typescript\nconst script: string = '${foreign}';\n\`\`\``,
  ])
    check(body, {}, { code: 'RESOURCE_PATH' });
});

test('convention workflow checks distinguish TypeScript fences from literal examples', () => {
  const path = 'conventions/rules/testing/testing.md';
  const script = '.agents/skills/other/scripts/check.mjs';
  const check = (lang) => {
    const text = [
      '---',
      `trigger: ["node ${script}"]`,
      '---',
      '# Testing',
      `node ${script}`,
      `\`\`\`${lang}`,
      `const file: string = '${script}';`,
      '\`\`\`',
    ].join('\n');
    validateConventions([{ path, text }]);
  };
  assert.doesNotThrow(() => check('text'));
  assert.throws(() => check('typescript'), { code: 'RESOURCE_PATH', path });
});

test('quoted links, references, images and HTML remain active across resource boundaries', () => {
  for (const body of [
    '> Follow [Other](../other/SKILL.md).',
    '> Follow [Other][ref].\n\n[ref]: ../other/SKILL.md',
    '> ![Other](../other/references/diagram.svg)',
    '> <a href="../other/SKILL.md">Other</a>',
    '> > Follow [Other](../other/SKILL.md).',
  ])
    check(body, {}, invalid);
  for (const body of [
    '> [Other](other.md)',
    '> > [Other](other.md)',
    '> <img src="other.md">',
  ]) {
    const conventions = [
      {
        path: 'conventions/rules/testing/testing.md',
        text:
          '---\ntrigger:\n  - Read when testing.\n---\n# Testing\n\n' + body,
      },
      {
        path: 'conventions/rules/testing/other.md',
        text: '---\ntrigger:\n  - Read when reviewing.\n---\n# Other\n',
      },
    ];
    assert.throws(() => validateConventions(conventions), invalid, body);
  }
});

test('bundled support links resolve from each file and survive complete skill movement', () => {
  const support = {
    'references/index.md': bytes(
      '> [Before](cases/before%20file.md?raw=1#example)\n\n![Diagram](../assets/diagram.svg)\n',
    ),
    'references/cases/before file.md': bytes('# Example\n'),
    'assets/diagram.svg': bytes('<svg/>'),
  };
  const body =
    '[Index](references/index.md) [Directory](references/) [Root](.) [Self](#sample)';
  check(body, support);
  assert.doesNotThrow(() =>
    validate(sample(body, support, 'moved/resources/sample')),
  );

  for (const name of Object.keys(support)) {
    const incomplete = { ...support };
    delete incomplete[name];
    check(body, incomplete, missing);
  }
  for (const link of [
    '[Missing](references/missing.md)',
    '[Wrong case](references/Index.md)',
    '[Literal character](references%5Cindex.md)',
    '[Missing](/.agents/skills/sample/references/missing.md)',
    '[Wrong case](/.AGENTS/skills/sample/references/index.md)',
    '> [Missing](references/missing.md)',
    '> <img src="assets/missing.svg">',
    '[Missing][ref]\n\n[ref]: references/missing.md',
  ])
    check(link, support, missing);
  check('```markdown\n[Missing](references/missing.md)\n```');
});

test('encoded filename delimiters are distinct from real query and fragment boundaries', () => {
  const support = {
    'references/notes#1.md': bytes('# Notes\n'),
    'references/part\\name.md': bytes('# Literal\n'),
    'references/notes.md': bytes('# Ordinary notes\n'),
  };
  for (const link of [
    'references/notes%231.md',
    'references/part%5Cname.md',
    'references/notes%231.md#details',
    'references/notes%231.md?raw=1#details',
    'references/notes.md#details',
    'references/notes.md?raw=1#details',
  ])
    check(linkTo(link), support);
  for (const link of [
    'references/notes%231.md',
    'references/notes%231.md#details',
  ])
    check(
      linkTo(link),
      { 'references/notes': bytes('Wrong prefix file\n') },
      missing,
    );
  check(
    '[Missing](references/notes#1.md)',
    { 'references/notes#1.md': bytes('# Notes\n') },
    missing,
  );
  for (const link of [
    'references/notes%GG.md',
    'references/notes%25231.md',
    'references/notes.md#bad%GG',
  ])
    check(linkTo(link), support, invalid);
  check('[Other](../other/SKILL.md%23example#details)', {}, invalid);
  check('[Web](https://example.org/guide%23one?raw=1#details)');
});

test('directory references require an actual bundled directory rather than a same-named file', () => {
  const support = { 'references/note.md': bytes('# Note\n') };
  for (const link of ['references/', 'references/?raw=1#details', './'])
    check(linkTo(link), support);
  for (const link of [
    'references/note.md/',
    'references/note.md/?raw=1#details',
    'references/note.md%2F',
    'references/note.md/.',
  ])
    check(linkTo(link), support, missing);
});

test('active file URI links are rejected while literal examples remain teaching data', () => {
  const fileUri = { ...invalid, message: /File URI/ };
  const support = { 'references/note.md': bytes('# Note\n') };
  for (const link of [
    'file:///.agents/skills/sample/references/missing.md',
    'file:///.agents/skills/sample/references/note.md',
    'FiLe:///private/guide.md',
    'f%69le%3A%2F%2F%2Fprivate%2Fguide.md',
    'file%3A///private/guide.md',
  ])
    check(linkTo(link), support, fileUri);
  check('<a href="f&#105;le:///private/guide.md">Private</a>', {}, fileUri);
  for (const link of ['file:///bad%GG', 'f%2569le:///private/guide.md'])
    check(linkTo(link), {}, invalid);
  check('```markdown\n[Invalid](file:///private/guide.md)\n```');
  check('The example URI is `file:///private/guide.md`; it is literal data.');
  check('[Web](https://example.org/guide)');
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
});

test('nested convention body links resolve at their final path and trigger links resolve in AGENTS', async () => {
  const path = 'conventions/rules/team/testing.md';
  const ownBody = '[Own](#testing) [Project](../../../README.md)\n';
  const fs = memory({ [path]: convention() + ownBody });
  await run(fs);
  assert.equal(fs.text(path), convention() + ownBody);
  for (const text of [
    convention() + '[Other](../testing/other.md)\n',
    convention(
      'Testing',
      '"[Other](conventions/rules/testing/other.md) before testing."',
    ),
  ]) {
    const rejected = memory({
      [path]: text,
      'conventions/rules/testing/other.md': convention('Other'),
    });
    await blocked(rejected, 'sync', 'RESOURCE_LINK');
    assert.equal(rejected.text(path), text);
  }
});
