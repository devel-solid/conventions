import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memory } from '@devel-solid/conventions-utils/testing';
import { compose } from '../../src/utils/inventory.mjs';
import {
  createDefaults,
  createResources,
  defaultRules,
  run,
  bytes,
  convention,
} from './operations.mjs';

test('resource fixtures isolate inventories, templates and skill bytes', () => {
  const resources = createResources();
  const expected = structuredClone(resources);
  resources.inventory.defaults[0].path = 'changed';
  resources.skills['conventions-write']['SKILL.md'].fill(0);
  resources.conventions['conventions-cli.md'].fill(0);
  defaultRules().usageTemplate.fill(0);
  createDefaults()[0].bytes.fill(0);
  assert.deepEqual(createResources(), expected);
  assert.deepEqual(
    defaultRules().usageTemplate,
    expected.conventions['conventions-usage.md'],
  );
  assert.deepEqual(
    createDefaults()[0].bytes,
    expected.conventions['conventions-cli.md'],
  );
});

test('new resources flow from package results through install and targeted repair', async () => {
  const fs = memory();
  const extra = {
    id: 'new-testing',
    path: 'rules/quality/testing.md',
    bytes: bytes(
      convention().replace(
        'trigger:',
        'defaultConvention: new-testing\ntrigger:',
      ),
    ),
  };
  const { skills } = createResources();
  const skill = skills['conventions-write'];
  const file = 'examples/renamed.md';
  skill[file] = skill['references/note.md'];
  delete skill['references/note.md'];
  const assets = compose('2.1.0', skills, [...createDefaults(), extra]);
  const destination = 'conventions/' + extra.path;
  const support = '.agents/skills/conventions-write/' + file;
  await run(fs, 'install', {}, 0, assets);
  assert.equal(fs.text(support), 'Own support.\n');
  assert.match(fs.text('AGENTS.md'), /rules\/quality\/testing.md/);
  fs.io.unlink(fs.root + '/' + destination);
  fs.io.unlink(fs.root + '/' + support);
  await run(fs, 'doctor', { fix: true }, 0, assets);
  assert.equal(fs.text(support), 'Own support.\n');
  assert.equal(fs.text(destination), Buffer.from(extra.bytes).toString());
});

test('inventory validation checks resource ownership, compatibility and identities', () => {
  const { skills } = createResources();
  const defaults = createDefaults();
  const write = skills['conventions-write'];
  const original = Buffer.from(write['SKILL.md']).toString();
  const stamp = (value) =>
    (write['SKILL.md'] = bytes(
      original.replace(
        'license:',
        'compatibility: ' + JSON.stringify(value) + '\nlicense:',
      ),
    ));
  stamp('📝'.repeat(500));
  compose('2.1.0', skills, defaults);
  for (const invalid of ['  ', 42, 'a'.repeat(501)]) {
    stamp(invalid);
    assert.throws(() => compose('2.1.0', skills, defaults), /compatibility/);
  }
  assert.throws(
    () => compose('0.1.0', createResources().skills, defaults),
    /provenance/,
  );
  assert.throws(
    () =>
      compose('2.1.0', createResources().skills, [
        { ...defaults[0], id: 'wrong' },
      ]),
    /defaultConvention identity/,
  );
});
