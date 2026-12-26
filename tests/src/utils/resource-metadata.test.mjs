import assert from 'node:assert/strict';
import test from 'node:test';
import { bytes, skill } from '../operations.mjs';
import { validateSkill } from '../../../src/utils/resource-metadata.mjs';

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
