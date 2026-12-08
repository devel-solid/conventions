import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { memory } from './memory.mjs';
import * as author from '../../assets/templates/skills/agentscli-write-conventions/scripts/check.mjs';
import { execute } from '../../assets/templates/skills/agentscli-build-agents/scripts/lib/runtime.mjs';
const entry =
  '---\nname: agentscli-build-agents\ndescription: Build requested instructions.\nlicense: MIT\nmetadata:\n  generatedBy: "@devel-solid/agentscli"\n  generatorVersion: "0.4.0"\n---\n# Build\n';
const base = '.agents/skills/agentscli-build-agents';
function fixture(files = {}) {
  const state = memory({
    [`${base}/SKILL.md`]: entry,
    [`${base}/scripts/lib/index.mjs`]: 'export const local = true;\n',
    ...files,
  });
  const fs = {
    lstatSync(path) {
      const n = state.nodes.get(path);
      if (!n) {
        const e = new Error('Missing path');
        e.code = 'ENOENT';
        throw e;
      }
      return {
        isFile: () => n.kind === 'file',
        isDirectory: () => n.kind === 'directory',
        isSymbolicLink: () => n.kind === 'link',
        nlink: n.nlink ?? 1,
      };
    },
    readdirSync: (path) => state.io.names(path),
    readFileSync: (path, encoding) =>
      encoding
        ? state.text(path.slice(state.root.length + 1))
        : state.io.read(path),
  };
  return { ...state, fs };
}
test(`conventions discovery parses only leading canonical metadata and ignores body examples`, () => {
  assert.equal(author.isBuildIdentity(entry), true);
  assert.equal(
    author.isBuildIdentity(
      '---\nname: shared-example\ndescription: Example.\n---\n```yaml\n' +
        entry +
        '\n```',
    ),
    false,
  );
  assert.equal(author.isBuildIdentity('# Example\n' + entry), false);
  assert.equal(
    author.isBuildIdentity(
      entry.replace('name: agentscli-build-agents', 'name: other'),
    ),
    false,
  );
});
test(`conventions never imports a shared body-example impostor when the genuine engine is missing`, async () => {
  const fs = fixture();
  for (const path of [...fs.nodes.keys()])
    if (path.startsWith(join(fs.root, base))) fs.nodes.delete(path);
  fs.put(
    '.agents/skills/shared-example/SKILL.md',
    '---\nname: shared-example\ndescription: Teach skill syntax.\n---\n```yaml\n' +
      entry +
      '\n```',
  );
  fs.put(
    '.agents/skills/shared-example/scripts/lib/index.mjs',
    'throw new Error("downloaded code");',
  );
  let loaded = false;
  const response = await author.check(['--repo-root', fs.root], {
    fs: fs.fs,
    load: async () => {
      loaded = true;
      throw new Error('must not load');
    },
  });
  assert.equal(response.exitCode, 2);
  assert.equal(loaded, false);
});
test(`conventions rejects linked and hardlinked entries, indexes, ancestors, and portable aliases before import`, async () => {
  for (const [path, override] of [
    [`${base}/SKILL.md`, { kind: 'link' }],
    [`${base}/scripts/lib/index.mjs`, { nlink: 2 }],
    [`${base}/scripts`, { kind: 'link' }],
  ]) {
    const fs = fixture(),
      node = fs.nodes.get(join(fs.root, path));
    Object.assign(node, override);
    let loaded = false;
    const response = await author.check(['--repo-root', fs.root], {
      fs: fs.fs,
      load: async () => {
        loaded = true;
        return {};
      },
    });
    assert.equal(response.exitCode, 2, path);
    assert.equal(loaded, false, path);
  }
  const fs = fixture();
  fs.put('.agents/skills/AGENTSCLI-BUILD-AGENTS/extra.txt', 'alias');
  assert.throws(
    () => author.discoverEngine(fs.root, { fs: fs.fs }),
    /canonical|alias/,
  );
});
test(`conventions loads only the verified local engine and requests read-only validation`, async () => {
  const fs = fixture(),
    calls = [];
  const response = await author.check(['--repo-root', fs.root], {
    fs: fs.fs,
    load: async (path) => {
      assert.equal(path, join(fs.root, base, 'scripts/lib/index.mjs'));
      return {
        execute: async (...args) => {
          calls.push(args);
          return { exitCode: 0, result: { ok: true } };
        },
      };
    },
  });
  assert.equal(response.exitCode, 0);
  assert.deepEqual(calls, [['validate', { repoRoot: fs.root }]]);
});

test(`conventions ignores unrelated files in the root and its ancestors`, async () => {
  for (const relative of ['project-settings.yml', '../project-settings.yml']) {
    const content = 'this: [is not valid YAML',
      state = fixture({ [relative]: content }),
      file = join(state.root, relative),
      read = state.fs.readFileSync,
      calls = [];
    state.fs.readFileSync = (path, ...args) => {
      assert.notEqual(path, file);
      return read(path, ...args);
    };
    const response = await author.check(['--repo-root', state.root], {
      fs: state.fs,
      load: async (path) => {
        assert.equal(path, join(state.root, base, 'scripts/lib/index.mjs'));
        return {
          execute: async (...args) => {
            calls.push(args);
            return { exitCode: 0, result: { ok: true } };
          },
        };
      },
    });
    assert.equal(response.exitCode, 0, relative);
    assert.deepEqual(calls, [['validate', { repoRoot: state.root }]]);
    assert.equal(state.text(relative), content);
    assert.equal(state.writes.length, 0);
  }
});

function validateWithEngine(state) {
  return author.check(['--repo-root', state.root], {
    fs: state.fs,
    load: async () => ({
      execute: (command, options) =>
        execute(command, options, { io: state.io }),
    }),
  });
}

test(`conventions validates empty and populated convention trees`, async () => {
  const state = fixture();
  let response = await validateWithEngine(state);
  assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  assert.equal(state.writes.length, 0);
  state.put(
    '.agentscli/conventions/regras-do-projeto.md',
    '---\ntrigger:\n  - Ao alterar o projeto.\n---\n# Regras do projeto\n\nPreserve as decisões existentes.\n',
  );
  response = await validateWithEngine(state);
  assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  assert.equal(state.writes.length, 0);
});

test(`conventions preserves unrelated authored files during validation`, async () => {
  const authored = 'this: [is not valid YAML';
  const state = fixture({ 'notes/project.yml': authored });
  const response = await validateWithEngine(state);
  assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  assert.equal(state.text('notes/project.yml'), authored);
  assert.equal(state.writes.length, 0);
});

test('authorship validation preserves handwritten root instructions without reading or planning their replacement', async () => {
  const handwritten =
    '# Handwritten instructions\r\nKeep existing policies.\r\n';
  const state = fixture({ 'AGENTS.md': handwritten });
  const read = state.io.read;
  state.io.read = (path) => {
    assert.notEqual(path, join(state.root, 'AGENTS.md'));
    return read(path);
  };
  const result = await validateWithEngine(state);
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.result.changes, []);
  assert.equal(state.writes.length, 0);
  state.io.read = read;
  assert.equal(state.text('AGENTS.md'), handwritten);
  for (const options of [{}, { dryRun: true }, { check: true }]) {
    const blocked = await execute(
      'sync',
      { repoRoot: state.root, ...options },
      { io: state.io },
    );
    assert.equal(blocked.exitCode, 2);
    assert.equal(blocked.result.diagnostics[0].code, 'DOCUMENT_CONFLICT');
    assert.equal(state.writes.length, 0);
  }
});

test('an explicitly scoped filename repair makes strict authorship validation usable again', async () => {
  const original =
    '---\r\ntrigger:\r\n  - Read when changing tests.\r\n---\r\n# Test focus\r\n\r\nKeep one behavior per test.\r\n';
  const old = '.agentscli/conventions/wrong-name.md';
  const target = '.agentscli/conventions/test-focus.md';
  const state = fixture({
    [old]: original,
    'notes/unrelated.md': 'Preserve this.',
  });
  const rejected = await validateWithEngine(state);
  assert.equal(rejected.exitCode, 2);
  assert.equal(rejected.result.diagnostics[0].code, 'SOURCE_FILENAME');
  assert.equal(state.writes.length, 0);
  // The agent applies the approved minimal repair, not the read-only checker.
  state.io.rename(join(state.root, old), join(state.root, target));
  const repaired = await validateWithEngine(state);
  assert.equal(repaired.exitCode, 0);
  assert.equal(state.text(target), original);
  assert.equal(state.text('notes/unrelated.md'), 'Preserve this.');
  const writes = state.writes.length;
  assert.equal((await validateWithEngine(state)).exitCode, 0);
  assert.equal(state.writes.length, writes);
});

test(`conventions validates the public source package through its installed build skill`, async () => {
  const state = fixture({
    'package.json': JSON.stringify({
      name: '@devel-solid/agentscli',
      bin: { agentscli: 'dist/cli.js' },
    }),
  });
  const response = await validateWithEngine(state);
  assert.equal(response.exitCode, 0, JSON.stringify(response.result));
  assert.equal(state.writes.length, 0);
});
