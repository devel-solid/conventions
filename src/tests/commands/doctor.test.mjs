import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { memory } from '../helpers/memory.mjs';
import {
  run,
  resources,
  convention,
  preview,
  assertFiles,
} from '../helpers/operations.mjs';
import { INDEX_HEADER } from '../../commands/sync.mjs';

const path = 'conventions/rules/conventions/conventions-cli.md';
const template = resources.conventions['conventions-cli.md'];
const entry = '.agents/skills/conventions-build/SKILL.md';
const lock = 'skills-lock.json';
const fix = { fix: true };
const codes = (result) => result.diagnostics.map((item) => item.code);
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

test('first install previews its complete index, then exposes the default to agents without a second sync', async () => {
  const fs = memory({ 'conventions/rules/testing/testing.md': convention() });
  const plan = await run(fs, 'install', preview);
  assert.deepEqual(plan.health, { exitCode: 0, projected: true });
  assert.deepEqual(plan.diagnostics, []);
  const paths = plan.changes.map((c) => c.path);
  assert.ok(paths.includes(path) && paths.indexOf(path) < paths.indexOf(entry));
  assert.equal(paths.at(-1), 'AGENTS.md');
  const applied = await run(fs, 'install');
  assert.deepEqual(
    applied.changes.map((c) => c.path),
    paths,
  );
  assert.deepEqual(applied.health, { exitCode: 0, projected: false });
  assertFiles(fs, { [path]: template });
  assert.match(
    fs.text('AGENTS.md'),
    /### Conventions CLI[\s\S]*conventions-cli\.md[\s\S]*### Testing/,
  );
  assert.deepEqual((await run(fs, 'doctor')).diagnostics, []);
  assert.deepEqual((await run(fs, 'install')).changes, []);
});

test('doctor combines missing, outdated and incomplete skills and ignores unrelated trees', async () => {
  const fs = await installed({
    '.agents/skills/unrelated/SKILL.md': 'foreign',
  });
  const other = '.agents/skills/conventions-write/SKILL.md';
  fs.put(other, fs.text(other).replace('2.1.0', '1.0.0'));
  remove(fs, entry);
  remove(fs, '.agents/skills/conventions-optimize/scripts/validate.mjs');
  for (const method of ['names', 'info', 'read']) {
    const original = fs.io[method];
    fs.io[method] = (file) => {
      assert.ok(!file.includes('/unrelated'));
      return original(file);
    };
  }
  const result = await run(fs, 'doctor', {}, 2);
  assert.deepEqual(codes(result), [
    'SKILL_OUTDATED',
    'SKILL_MISSING',
    'SKILL_INCOMPLETE',
  ]);
  assert.deepEqual(
    result.diagnostics.map((d) => d.severity),
    ['warning', 'error', 'error'],
  );
  assert.deepEqual(result.changes, []);
  assert.deepEqual(fs.writes, []);
  await run(fs, 'doctor', fix);
  assert.deepEqual(codes(await run(fs, 'doctor')), []);
});

test('doctor reports only exact product registrations and never discloses or changes lockfile contents', async () => {
  const fs = await installed();
  for (const [text, expected, code] of [
    [
      '{"skills":{"conventions-build-extra":{},"other":{"name":"conventions-build"}}}',
      0,
    ],
    [
      '{"skills":{"other":{},"conventions-build":{"source":"private-fixture"}}}',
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
    const repaired = await run(fs, 'doctor', fix, expected);
    assert.deepEqual(repaired.diagnostics, current.diagnostics);
    assert.equal(fs.text(lock), text);
    assert.deepEqual(fs.writes, []);
  }
});

test('only missing defaults are restored and previews never disguise current findings', async () => {
  const fs = await installed();
  remove(fs, path);
  const missing = await run(fs, 'doctor', {}, 1);
  assert.deepEqual(codes(missing), ['DEFAULT_MISSING', 'INDEX_STALE']);
  const refresh = await run(fs, 'install');
  assert.deepEqual(codes(refresh), ['DEFAULT_MISSING']);
  assert.match(refresh.diagnostics[0].message, /doctor --fix/);
  assert.equal(fs.text('AGENTS.md'), INDEX_HEADER);
  const newer = structuredClone(resources);
  const latest = Buffer.from(
    Buffer.from(template).toString() + '\nAdded in this package.\n',
  );
  newer.conventions['conventions-cli.md'] = latest;
  const plan = await run(fs, 'doctor', { ...preview, ...fix }, 0, newer);
  assert.deepEqual(plan.initialDiagnostics, refresh.diagnostics);
  assert.deepEqual(plan.health, { exitCode: 0, projected: true });
  assert.deepEqual(
    plan.changes.map((c) => c.path),
    [path, 'AGENTS.md'],
  );
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 1)), ['DEFAULT_MISSING']);
  const fixed = await run(fs, 'doctor', fix, 0, newer);
  assert.deepEqual(
    fixed.changes,
    plan.changes.map((c) => ({ ...c, status: 'completed' })),
  );
  assertFiles(fs, { [path]: latest });
  assert.deepEqual((await run(fs, 'doctor', fix)).changes, []);
  assertFiles(fs, { [path]: latest });
});

test('doctor preserves relocated or translated defaults, reports index drift and protects foreign documents', async () => {
  const fs = await installed({ [moved]: translated });
  assert.equal(fs.nodes.has(join(fs.root, path)), false);
  assert.match(
    fs.text('AGENTS.md'),
    /### Manutenção[\s\S]*time\/manutencao\.md/,
  );
  assert.deepEqual(codes(await run(fs, 'doctor')), []);
  remove(fs, 'AGENTS.md');
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 1)), ['INDEX_MISSING']);
  await run(fs, 'doctor', fix);
  fs.put(moved, translated.replace('atualizar', 'reparar'));
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 1)), ['INDEX_STALE']);
  await run(fs, 'install');
  assert.match(fs.text('AGENTS.md'), /antes de reparar/);
  for (const source of [
    '# Local instructions',
    '---\ngeneratedBy: foreign\n---\n',
  ]) {
    fs.put('AGENTS.md', source);
    assert.deepEqual(codes(await run(fs, 'doctor', fix, 1)), [
      'DOCUMENT_CONFLICT',
    ]);
    assert.deepEqual(codes(await run(fs, 'install')), ['DOCUMENT_CONFLICT']);
    assert.equal(fs.text('AGENTS.md'), source);
    assert.equal(fs.nodes.has(join(fs.root, path)), false);
  }
});

test('occupied paths, duplicate claims and invalid agreements cannot authorize a template copy', async () => {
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
    const result = await run(fs, 'doctor', fix, 2);
    assert.ok(codes(result).includes(code));
    assert.ok(!codes(result).includes('DEFAULT_MISSING'));
    assertFiles(fs, files);
    assert.equal(fs.nodes.has(join(fs.root, path)), Object.hasOwn(files, path));
    assert.deepEqual(fs.writes, []);
  }
});

test('a conflicting product entrypoint blocks repair before any write and reports other findings', async () => {
  const fs = await installed();
  remove(fs, path);
  fs.put(entry, '# Foreign procedure');
  for (const options of [{}, fix, { ...fix, ...preview }]) {
    const result = await run(fs, 'doctor', options, 2);
    assert.ok(codes(result).includes('SKILL_CONFLICT'));
    assert.ok(codes(result).includes('DEFAULT_MISSING'));
    assert.deepEqual(result.changes, []);
  }
  assert.deepEqual(fs.writes, []);
  assert.equal(fs.text(entry), '# Foreign procedure');
});

test('repair refreshes only affected skills and reports unresolved findings after safe changes', async () => {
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
  const plan = await run(fs, 'doctor', { ...fix, ...preview }, 2);
  const result = await run(fs, 'doctor', fix, 2);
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
    [entry]: resources.skills['conventions-build']['SKILL.md'],
  });
  assert.deepEqual((await run(fs, 'doctor', fix, 2)).changes, []);
});

test('failure before the first skill entrypoint permits retry without overwriting the new agreement', async () => {
  const fs = memory();
  const rename = fs.io.rename;
  fs.io.rename = (from, to) => {
    if (to.endsWith('/SKILL.md')) throw new Error('interrupted');
    rename(from, to);
  };
  const failed = await run(fs, 'install', {}, 3);
  assert.equal(failed.changes.find((c) => c.path === path).status, 'completed');
  assert.equal(failed.changes.at(-1).status, 'pending');
  const edited = fs.text(path) + '\nA local edit.\n';
  fs.put(path, edited);
  fs.io.rename = rename;
  await run(fs, 'install');
  assert.equal(fs.text(path), edited);
  assert.deepEqual(codes(await run(fs, 'doctor')), []);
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
    const options = command === 'doctor' ? fix : {};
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
  const result = await run(fs, 'doctor', fix);
  assert.deepEqual(
    result.changes.map((c) => c.path),
    [entry],
  );
  assert.deepEqual(result.health, { exitCode: 0, projected: false });
});

test('interrupted upgrades keep the old skill version visible until all support is current', async () => {
  const fs = await installed();
  const support = '.agents/skills/conventions-build/scripts/lib/index.mjs';
  fs.put(entry, fs.text(entry).replace('2.1.0', '1.0.0'));
  fs.put(support, 'previous runtime');
  const rename = fs.io.rename;
  fs.io.rename = (from, to) => {
    if (to === join(fs.root, support)) throw new Error('interrupted');
    rename(from, to);
  };
  await run(fs, 'doctor', fix, 3);
  fs.io.rename = rename;
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 1)), ['SKILL_OUTDATED']);
  await run(fs, 'doctor', fix);
  const files = resources.skills['conventions-build'];
  assertFiles(fs, {
    [entry]: files['SKILL.md'],
    [support]: files['scripts/lib/index.mjs'],
  });
});

test('repair replaces obsolete managed file layouts blocking a support directory', async () => {
  const fs = await installed();
  const directory = '.agents/skills/conventions-build/scripts/lib';
  remove(fs, directory + '/index.mjs');
  fs.put(directory, 'obsolete');
  assert.deepEqual(codes(await run(fs, 'doctor', {}, 2)), ['SKILL_INCOMPLETE']);
  const previewResult = await run(fs, 'doctor', { ...preview, ...fix });
  assert.equal(previewResult.health.exitCode, 0);
  await run(fs, 'doctor', fix);
  assert.equal(fs.text(directory + '/index.mjs'), 'Operational support.\n');
});
