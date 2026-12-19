import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnose } from '../../.agents/skills/conventions-publish/scripts/versions.mjs';
import { origin } from '../../scripts/delivery-tools.mjs';

const base = 'a'.repeat(40),
  commit = 'b'.repeat(40),
  oid = 'c'.repeat(40),
  head = 'd'.repeat(40);
const version = '1.9.9',
  name = '@devel-solid/conventions';
const integrity = 'sha512-' + 'A'.repeat(86) + '==';
function fixture() {
  const pkg = {
    name,
    version,
    license: 'MIT',
    bin: { conventions: 'dist/cli.js' },
    os: ['linux', 'darwin'],
    files: ['dist'],
    engines: { node: '24', pnpm: '12' },
  };
  const manifest = JSON.stringify(pkg);
  const data = {
    name,
    version,
    versions: ['0.0.0-stage', version],
    'dist-tags': { latest: version },
    'dist.integrity': integrity,
  };
  const tag = {
    sha: oid,
    tag: 'conventions-v' + version,
    object: { type: 'commit', sha: commit },
    message: 'Integrity: ' + integrity + '\n',
  };
  const calls = [];
  const io = {
    root: '/repo',
    node: '24',
    read: (p) => (p === '.nvmrc' ? '24' : manifest),
    fs: {
      existsSync: () => true,
      realpathSync: (p) => p,
      lstatSync: () => ({
        isFile: () => true,
        isSymbolicLink: () => false,
        nlink: 1,
      }),
      readFileSync: () => manifest,
    },
    tags: [oid + '\trefs/tags/' + tag.tag],
    data,
    tag,
    calls,
    git(args) {
      calls.push(args.join(' '));
      const [cmd, key] = args;
      if (cmd === 'remote' && key === 'get-url') return origin;
      if (cmd === 'rev-parse')
        return {
          '--show-toplevel': '/repo',
          '--is-shallow-repository': 'false',
          HEAD: head,
        }[key];
      if (cmd === 'show') return manifest;
      if (cmd === 'ls-remote')
        return [base + '\trefs/heads/main', ...io.tags].join('\n');
      if (cmd === 'merge-base') return key === '--is-ancestor' ? '' : base;
      if (cmd === 'rev-list') return key.startsWith(commit) ? base : head;
      if (cmd === 'diff')
        return args.at(-1).startsWith(commit)
          ? 'package.json\0'
          : args.at(-1).includes('..')
            ? 'skill.md\0'
            : key === '--cached'
              ? 'staged\0'
              : 'edited\0';
      if (cmd === 'ls-files') return 'new file \0';
      assert.fail(cmd);
    },
    gh(args) {
      assert.deepEqual(args, [
        'api',
        'repos/devel-solid/conventions/git/tags/' + oid,
      ]);
      return JSON.stringify(tag);
    },
    pnpm(args) {
      if (args[0] === '--version') return '12';
      assert.equal(args[0], 'view');
      return JSON.stringify(data);
    },
  };
  return io;
}
test('read-only release history separates previously integrated changes from pending work', () => {
  const io = fixture();
  const r = diagnose([base], io);
  assert.deepEqual(r.release, { commit, tag: io.tag.tag, integrity });
  assert.ok(
    io.calls.includes('merge-base --is-ancestor ' + commit + ' ' + base),
  );
  assert.deepEqual(r.integrated, {
    range: commit + '..' + base,
    commits: [base],
    paths: ['package.json'],
  });
  assert.deepEqual(r.branch, {
    range: base + '..' + head,
    commits: [head],
    paths: ['skill.md'],
  });
  assert.deepEqual(
    [r.staged, r.unstaged, r.untracked],
    [['staged'], ['edited'], ['new file ']],
  );
});
test('unverified annotations, missing tags and unreachable commits block diagnosis', () => {
  for (const mutate of [
    (io) => (io.tags = []),
    (io) => (io.tag.object.type = 'tag'),
    (io) => (io.tag.message += 'Integrity: ' + integrity),
    (io) => (io.data['dist.integrity'] = integrity.replaceAll('A', 'B')),
    (io) => {
      const git = io.git;
      io.git = (a) => {
        if (a[1] === '--is-ancestor') throw Error();
        return git(a);
      };
    },
  ]) {
    const io = fixture();
    mutate(io);
    assert.throws(() => diagnose([base], io));
  }
});

test('numeric choices report remote collisions without choosing an impact', () => {
  const io = fixture();
  io.tags.push(head + '\trefs/tags/conventions-v1.9.10');
  io.data.versions.push('1.10.0');
  const { candidates } = diagnose([base, '2.3.4'], io);
  assert.deepEqual(
    candidates.map((c) => [c.kind, c.version, c.available]),
    [
      ['patch', '1.9.10', false],
      ['minor', '1.10.0', false],
      ['major', '2.0.0', true],
      ['explicit', '2.3.4', true],
    ],
  );
  assert.match(candidates[0].reason, /Occupied/);
  assert.match(candidates[1].reason, /Occupied/);
  io.data.versions.push('2.3.4');
  for (const target of ['2.3.4', '1.9.8', '1.9.9', '3.0.0-beta'])
    assert.equal(
      diagnose([base, target], io).candidates.at(-1).available,
      false,
    );
});
test('incomplete history, moved main and an unpublished version prevent preparation', () => {
  const io = fixture(),
    git = io.git;
  io.git = (a) => (a[1] === '--is-shallow-repository' ? 'true' : git(a));
  assert.throws(() => diagnose([base], io), /history/);
  io.git = git;
  assert.throws(() => diagnose([head], io), /moved/);
  io.data['dist-tags'].latest = io.data.version = '1.9.8';
  io.data.versions = ['1.9.8'];
  assert.throws(() => diagnose([base], io), /pending release/);
});
