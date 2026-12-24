import { compose } from '../../src/utils/inventory.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from '@devel-solid/conventions-utils/testing';
import {
  run,
  createResources,
  convention,
  assertFiles,
  defaultRules,
  createDefaults,
  codes,
} from '../utils/operations.mjs';

const entry = '.agents/skills/conventions-optimize/SKILL.md';
const lock = 'skills-lock.json';
const translated = convention('Manutenção', 'Leia antes de atualizar.').replace(
  'trigger:',
  'defaultConvention: conventions-cli\ntrigger:',
);
const moved = 'conventions/rules/time/manutencao.md';
const remove = (fs, file) => fs.nodes.delete(join(fs.root, file));

async function installed(files = {}) {
  const fs = memory(files);
  await run(fs, 'install');
  fs.writes.length = 0;
  return fs;
}

test('repair supplies missing usage guidance alongside a relocated customized CLI default', async () => {
  const { path, usage, usageTemplate } = defaultRules();
  const fs = await installed({ [moved]: translated });
  remove(fs, usage);
  assert.deepEqual(codes(await run(fs, 'install')), ['DEFAULT_MISSING']);
  assert.equal(fs.nodes.has(join(fs.root, usage)), false);
  const result = await run(fs, 'doctor', { fix: true });
  assert.deepEqual(
    result.changes.map((c) => c.path),
    [usage, 'AGENTS.md'],
  );
  assertFiles(fs, { [moved]: translated, [usage]: usageTemplate });
  assert.equal(fs.nodes.has(join(fs.root, path)), false);
  assert.match(fs.text('AGENTS.md'), /### Conventions usage/);
});

test('a default filename occupied under another topic blocks copying on install and repair', async () => {
  const { usage } = defaultRules();
  const other = 'conventions/rules/team/conventions-usage.md';
  const files = { [other]: convention('Conventions usage') };
  const fs = memory(files);
  for (const [command, options, status] of [
    ['install', { dryRun: true }, 0],
    ['install', {}, 0],
    ['doctor', { fix: true, dryRun: true }, 2],
    ['doctor', { fix: true }, 2],
  ]) {
    const result = await run(fs, command, options, status);
    assert.deepEqual(codes(result), ['DEFAULT_CONFLICT']);
    assert.equal(result.diagnostics[0].path, other);
    assert.ok(!result.changes.some((c) => c.path === usage));
    assert.equal(fs.nodes.has(join(fs.root, usage)), false);
    assertFiles(fs, files);
  }
});

test('doctor diagnoses and repairs missing active skills without inspecting retired Build', async () => {
  const fs = await installed();
  const legacy = '.agents/skills/conventions-build';
  fs.put(legacy, '', { kind: 'link' });
  remove(fs, entry);
  const sync = '.agents/skills/conventions-write/scripts/sync.mjs';
  remove(fs, sync);
  const result = await run(fs, 'doctor', {}, 2);
  assert.deepEqual(codes(result), ['SKILL_INCOMPLETE', 'SKILL_MISSING']);
  assert.deepEqual(
    (await run(fs, 'doctor', { fix: true })).changes.map((c) => c.path),
    [sync, entry],
  );
  assert.equal(fs.io.info(join(fs.root, legacy)).kind, 'link');
});

test('doctor combines outdated and incomplete skills and ignores unrelated trees', async () => {
  const fs = await installed({
    '.agents/skills/unrelated/SKILL.md': 'foreign',
  });
  const other = '.agents/skills/conventions-write/SKILL.md';
  fs.put(other, fs.text(other).replace('2.1.0', '1.0.0'));
  remove(fs, '.agents/skills/conventions-optimize/scripts/validate.mjs');
  for (const method of ['names', 'info', 'read']) {
    const original = fs.io[method];
    fs.io[method] = (file) => {
      assert.ok(!file.includes('/unrelated'));
      return original(file);
    };
  }
  const result = await run(fs, 'doctor', {}, 2);
  assert.deepEqual(codes(result), ['SKILL_OUTDATED', 'SKILL_INCOMPLETE']);
  assert.deepEqual(
    result.diagnostics.map((d) => d.severity),
    ['warning', 'error'],
  );
  assert.deepEqual(result.changes, []);
  assert.deepEqual(fs.writes, []);
  await run(fs, 'doctor', { fix: true });
  assert.deepEqual(codes(await run(fs, 'doctor')), []);
});

test('doctor reports only exact product registrations and never discloses or changes lockfile contents', async () => {
  const fs = await installed();
  for (const [text, expected, code] of [
    [
      '{"skills":{"conventions-build":{},"conventions-optimize-extra":{},"other":{"name":"conventions-optimize"}}}',
      0,
    ],
    [
      '{"skills":{"other":{},"conventions-optimize":{"source":"private-fixture"}}}',
      1,
      'SKILL_LOCKED',
    ],
    ['{"skills":{"private-fixture":', 2, 'LOCKFILE_INVALID'],
    ['{"skills":[]}', 2, 'LOCKFILE_INVALID'],
    ['{}', 2, 'LOCKFILE_INVALID'],
  ]) {
    fs.put(lock, text);
    const current = await run(fs, 'doctor', {}, expected);
    assert.deepEqual(codes(current), code ? [code] : []);
    assert.ok(!JSON.stringify(current).includes('private-fixture'));
    const installed = await run(fs, 'install');
    assert.deepEqual(installed.diagnostics, current.diagnostics);
    assert.equal(installed.ok, true);
    assert.equal(installed.health.exitCode, expected);
    const repaired = await run(fs, 'doctor', { fix: true }, expected);
    assert.deepEqual(repaired.diagnostics, current.diagnostics);
    assert.equal(fs.text(lock), text);
    assert.deepEqual(fs.writes, []);
  }
});

test('only missing defaults are restored and previews never disguise current findings', async () => {
  const { path, template } = defaultRules();
  const resources = createResources();
  const fs = await installed();
  remove(fs, path);
  const missing = await run(fs, 'doctor', {}, 1);
  assert.deepEqual(codes(missing), ['DEFAULT_MISSING', 'INDEX_STALE']);
  // Restoring this rule alone would make the existing index current again.
  const repair = await run(fs, 'doctor', { fix: true, dryRun: true });
  assert.deepEqual(
    repair.changes.map((c) => c.path),
    [path],
  );
  const refresh = await run(fs, 'install');
  assert.deepEqual(codes(refresh), ['DEFAULT_MISSING']);
  assert.match(refresh.diagnostics[0].message, /doctor --fix/);
  assert.doesNotMatch(fs.text('AGENTS.md'), /### Conventions CLI/);
  assert.match(fs.text('AGENTS.md'), /### Conventions usage/);

  const latest = Buffer.from(
    Buffer.from(template).toString() + '\nAdded in this package.\n',
  );
  const defaults = createDefaults();
  const newer = compose('2.1.0', resources.skills, [
    { ...defaults[0], bytes: latest },
    defaults[1],
  ]);
  const plan = await run(fs, 'doctor', { dryRun: true, fix: true }, 0, newer);
  assert.deepEqual(plan.initialDiagnostics, refresh.diagnostics);
  assert.deepEqual(plan.health, { exitCode: 0, projected: true });
  assert.deepEqual(
    plan.changes.map((c) => c.path),
    [path, 'AGENTS.md'],
  );
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 1)), ['DEFAULT_MISSING']);
  const fixed = await run(fs, 'doctor', { fix: true }, 0, newer);
  assert.deepEqual(
    fixed.changes,
    plan.changes.map((c) => ({ ...c, status: 'completed' })),
  );
  assertFiles(fs, { [path]: latest });
  assert.deepEqual((await run(fs, 'doctor', { fix: true })).changes, []);
  assertFiles(fs, { [path]: latest });
});

test('doctor preserves relocated or translated defaults, reports index drift and protects foreign documents', async () => {
  const { path } = defaultRules();
  const fs = await installed({ [moved]: translated });
  assert.equal(fs.nodes.has(join(fs.root, path)), false);
  assert.match(
    fs.text('AGENTS.md'),
    /### Manutenção[\s\S]*time\/manutencao\.md/,
  );
  assert.deepEqual(codes(await run(fs, 'doctor')), []);
  remove(fs, 'AGENTS.md');
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 1)), ['INDEX_MISSING']);
  await run(fs, 'doctor', { fix: true });
  fs.put(moved, translated.replace('atualizar', 'reparar'));
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 1)), ['INDEX_STALE']);
  await run(fs, 'install');
  assert.match(fs.text('AGENTS.md'), /antes de reparar/);
  for (const source of [
    '# Local instructions',
    '---\ngeneratedBy: foreign\n---\n',
  ]) {
    fs.put('AGENTS.md', source);
    assert.deepEqual(codes(await run(fs, 'doctor', { fix: true }, 1)), [
      'DOCUMENT_CONFLICT',
    ]);
    assert.deepEqual(codes(await run(fs, 'install')), ['DOCUMENT_CONFLICT']);
    assert.equal(fs.text('AGENTS.md'), source);
    assert.equal(fs.nodes.has(join(fs.root, path)), false);
  }
});

test('occupied paths, duplicate claims and invalid agreements cannot authorize a template copy', async () => {
  const { path } = defaultRules();
  for (const [files, code] of [
    [{ [path]: convention('Conventions CLI') }, 'DEFAULT_CONFLICT'],
    [
      {
        [moved]: translated,
        'conventions/rules/other/backup.md': translated.replace(
          '# Manutenção',
          '# Backup',
        ),
      },
      'DUPLICATE_DEFAULT_CONVENTION',
    ],
    [{ [moved]: translated.replace('trigger:', 'wrong:') }, 'FIELDS'],
  ]) {
    const fs = await installed(files);
    const result = await run(fs, 'doctor', { fix: true }, 2);
    assert.ok(codes(result).includes(code));
    assert.ok(!codes(result).includes('DEFAULT_MISSING'));
    assertFiles(fs, files);
    assert.equal(fs.nodes.has(join(fs.root, path)), Object.hasOwn(files, path));
    assert.deepEqual(fs.writes, []);
  }
});

test('a conflicting product entrypoint blocks repair before any write and reports other findings', async () => {
  const { path } = defaultRules();
  const fs = await installed();
  remove(fs, path);
  fs.put(entry, '# Foreign procedure');
  for (const options of [{}, { fix: true }, { fix: true, dryRun: true }]) {
    const result = await run(fs, 'doctor', options, 2);
    assert.ok(codes(result).includes('SKILL_CONFLICT'));
    assert.ok(codes(result).includes('DEFAULT_MISSING'));
    assert.deepEqual(result.changes, []);
  }
  assert.deepEqual(fs.writes, []);
  assert.equal(fs.text(entry), '# Foreign procedure');
});

test('repair refreshes only affected skills and reports unresolved findings after safe changes', async () => {
  const { path, template } = defaultRules();
  const resources = createResources();
  const fs = await installed();
  const edited = '.agents/skills/conventions-write/references/note.md';
  const protectedFiles = {
    [edited]: 'Local note in an otherwise current skill',
    [lock]: '{"skills":{"conventions-write":{}}}',
    'AGENTS.md': '# Handwritten',
    'conventions/rules/testing/invalid.md': '# Draft',
  };
  for (const [file, contents] of Object.entries(protectedFiles))
    fs.put(file, contents);
  remove(fs, path);
  fs.put(entry, fs.text(entry).replace('2.1.0', '1.0.0'));
  const plan = await run(fs, 'doctor', { fix: true, dryRun: true }, 2);
  const result = await run(fs, 'doctor', { fix: true }, 2);
  assert.deepEqual(result.diagnostics, plan.diagnostics);
  assert.deepEqual(codes(result), [
    'SOURCE_TRIGGER',
    'DOCUMENT_CONFLICT',
    'SKILL_LOCKED',
  ]);
  assert.deepEqual(
    result.changes.map((c) => c.path),
    [path, entry],
  );
  assertFiles(fs, {
    ...protectedFiles,
    [path]: template,
    [entry]: resources.skills['conventions-optimize']['SKILL.md'],
  });
  assert.deepEqual((await run(fs, 'doctor', { fix: true }, 2)).changes, []);
});

test('an operational failure during the final assessment preserves completed effects and does not claim health', async () => {
  for (const command of ['install', 'doctor']) {
    const fs = await installed();
    remove(fs, entry);
    const read = fs.io.read;
    fs.io.read = (file) => {
      if (file === join(fs.root, entry)) throw new Error('final read failed');
      return read(file);
    };
    const options = command === 'doctor' ? { fix: true } : {};
    const failed = await run(fs, command, options, 3);
    assert.deepEqual(codes(failed), ['IO_FAILURE']);
    assert.equal(failed.health, undefined);
    assert.deepEqual(failed.changes, [
      { path: entry, action: 'create', status: 'completed' },
    ]);
    fs.io.read = read;
    assert.deepEqual((await run(fs, command, options)).changes, []);
  }
});

test('read-only assessment gives I/O failure priority over existing findings', async () => {
  const fs = memory({ [lock]: '{}' });
  fs.io.read = () => {
    throw new Error('read failure');
  };
  const failed = await run(fs, 'doctor', {}, 3);
  assert.equal(failed.ok, false);
  assert.equal(failed.diagnostics[0].code, 'IO_FAILURE');
  assert.deepEqual(fs.writes, []);
});

test('an outdated skill on its own is a warning until explicitly repaired', async () => {
  const fs = await installed();
  fs.put(entry, fs.text(entry).replace('2.1.0', '1.0.0'));
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 1)), ['SKILL_OUTDATED']);
  const result = await run(fs, 'doctor', { fix: true });
  assert.deepEqual(
    result.changes.map((c) => c.path),
    [entry],
  );
  assert.deepEqual(result.health, { exitCode: 0, projected: false });
});

test('an outdated skill with missing support still reports an error', async () => {
  const fs = await installed();
  fs.put(entry, fs.text(entry).replace('2.1.0', '1.0.0'));
  const support = '.agents/skills/conventions-optimize/scripts/sync.mjs';
  remove(fs, support);

  const current = await run(fs, 'doctor', {}, 2);
  assert.deepEqual(codes(current), ['SKILL_OUTDATED', 'SKILL_INCOMPLETE']);
  const preview = await run(fs, 'doctor', { fix: true, dryRun: true });
  assert.deepEqual(preview.initialDiagnostics, current.diagnostics);
  assert.deepEqual(preview.diagnostics, []);
  assert.deepEqual(
    (await run(fs, 'doctor', { fix: true })).changes.map((c) => c.path),
    [support, entry],
  );
});

test('interrupted upgrades keep the old skill version visible until all support is current', async () => {
  const resources = createResources();
  const fs = await installed();
  const support = '.agents/skills/conventions-optimize/scripts/lib/index.mjs';
  fs.put(entry, fs.text(entry).replace('2.1.0', '1.0.0'));
  fs.put(support, 'previous runtime');
  const rename = fs.io.rename;
  fs.io.rename = (from, to) => {
    if (to === join(fs.root, support)) throw new Error('interrupted');
    rename(from, to);
  };
  await run(fs, 'doctor', { fix: true }, 3);
  fs.io.rename = rename;
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 1)), ['SKILL_OUTDATED']);
  await run(fs, 'doctor', { fix: true });
  const files = resources.skills['conventions-optimize'];
  assertFiles(fs, {
    [entry]: files['SKILL.md'],
    [support]: files['scripts/lib/index.mjs'],
  });
});

test('retrying a repair finishes replacements even when only one file was missing', async () => {
  const support = '.agents/skills/conventions-optimize/scripts/lib/index.mjs';
  const note = '.agents/skills/conventions-optimize/references/note.md';
  for (const missing of [entry, note]) {
    const fs = await installed();
    const files = { [support]: fs.text(support), [entry]: fs.text(entry) };
    remove(fs, missing);
    fs.put(support, 'broken runtime');
    const rename = fs.io.rename;
    fs.io.rename = (from, to) => {
      if (to === join(fs.root, support)) throw new Error('interrupted');
      rename(from, to);
    };
    await run(fs, 'doctor', { fix: true }, 3);
    fs.io.rename = rename;
    await run(fs, 'doctor', { fix: true });
    assertFiles(fs, files);
  }
});

test('repair replaces obsolete managed file layouts blocking a support directory', async () => {
  const fs = await installed();
  const directory = '.agents/skills/conventions-optimize/scripts/lib';
  remove(fs, directory + '/index.mjs');
  fs.put(directory, 'obsolete');
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 2)), ['SKILL_INCOMPLETE']);
  const previewResult = await run(fs, 'doctor', {
    dryRun: true,
    fix: true,
  });
  assert.equal(previewResult.health.exitCode, 0);
  await run(fs, 'doctor', { fix: true });
  assert.equal(fs.text(directory + '/index.mjs'), 'Operational support.\n');
});
