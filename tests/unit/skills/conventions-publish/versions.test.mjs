import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePullRequest } from '../../../../.agents/skills/conventions-publish/scripts/base.mjs';
import { diagnose } from '../../../../.agents/skills/conventions-publish/scripts/versions.mjs';
import { origin } from '../../../../.agents/skills/conventions-publish/scripts/tools.mjs';

const base = 'a'.repeat(40),
  older = 'b'.repeat(40),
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
    object: { type: 'commit', sha: base },
    message: 'Integrity: ' + integrity + '\n',
  };
  const run = {
    id: 41,
    run_attempt: 2,
    path: '.github/workflows/publish.yml',
    head_branch: 'main',
    head_sha: base,
    event: 'push',
    status: 'completed',
    conclusion: 'success',
  };
  const publish = {
    name: 'Publish to npm',
    head_sha: base,
    status: 'completed',
    conclusion: 'success',
  };
  const runs = { total_count: 1, workflow_runs: [run] };
  const jobs = { total_count: 1, jobs: [publish] };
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
    run,
    publish,
    runs,
    jobs,
    git(args) {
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
      if (cmd === 'merge-base') return base;
      if (cmd === 'rev-list') return head;
      if (cmd === 'diff')
        return args.at(-1).includes('..')
          ? 'skill.md\0'
          : key === '--cached'
            ? 'staged\0'
            : 'edited\0';
      if (cmd === 'ls-files') return 'new file \0';
      assert.fail(cmd);
    },
    github(path) {
      if (
        path ===
        'actions/workflows/publish.yml/runs?branch=main&event=push&head_sha=' +
          base
      )
        return runs;
      if (path === 'actions/runs/41/attempts/2/jobs') return jobs;
      assert.equal(path, 'git/tags/' + oid);
      return tag;
    },
    gh([command, path]) {
      assert.equal(command, 'api');
      const prefix = 'repos/devel-solid/conventions/';
      assert.ok(path.startsWith(prefix));
      return JSON.stringify(io.github(path.slice(prefix.length)));
    },
    pnpm(args) {
      if (args[0] === '--version') return '12';
      assert.equal(args[0], 'view');
      return JSON.stringify(data);
    },
  };
  return io;
}
test('diagnosis checks the exact published base and lists only branch and pending work', () => {
  const io = fixture();
  const r = diagnose([base], io);
  assert.deepEqual(r.release, { commit: base, tag: io.tag.tag, integrity });
  assert.ok(!Object.hasOwn(r, 'integrated'));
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
test('unverified annotations, missing tags and an older commit block diagnosis', () => {
  for (const mutate of [
    (io) => (io.tags = []),
    (io) => (io.tag.object.type = 'tag'),
    (io) => (io.tag.message += 'Integrity: ' + integrity),
    (io) => (io.data['dist.integrity'] = integrity.replaceAll('A', 'B')),
    (io) => (io.tag.object.sha = older),
  ]) {
    const io = fixture();
    mutate(io);
    assert.throws(() => diagnose([base], io));
  }
});

test('main needs its own successful publication before the next registry read', () => {
  for (const mutate of [
    (io) => (io.runs.total_count = 2),
    (io) => (io.run.head_sha = older),
    (io) => (io.run.path = '.github/workflows/node.yml'),
    (io) => (io.run.status = 'in_progress'),
    (io) => (io.run.conclusion = 'failure'),
    (io) => (io.jobs.jobs = []),
    (io) => (io.publish.head_sha = older),
    (io) => (io.publish.status = 'in_progress'),
    (io) => (io.publish.conclusion = 'skipped'),
    (io) => (io.publish.conclusion = 'failure'),
  ]) {
    const io = fixture();
    mutate(io);
    io.pnpm = ([action]) => {
      assert.equal(action, '--version');
      return '12';
    };
    assert.throws(() => diagnose([base], io), /Resume delivery/);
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

function pullRequest() {
  const { github, publish, tag } = fixture();
  const repo = { full_name: 'devel-solid/conventions' };
  const pr = { base: { ref: 'main', sha: base, repo }, head: { repo } };
  const registry = {
    name,
    'dist-tags': { latest: version },
    versions: { [version]: { dist: { integrity } } },
  };
  const io = {
    github,
    publish,
    tag,
    registry,
    pr,
    tagged: false,
    registryState: async () => registry,
    versionAt(sha) {
      assert.equal(sha, base);
      return version;
    },
    git(args) {
      if (args[0] === 'rev-parse') {
        assert.equal(args[1], 'refs/tags/conventions-v' + version);
        return oid;
      }
      assert.deepEqual(args, ['tag', '--list', 'conventions-v1.9.10']);
      return io.tagged ? args[2] : '';
    },
  };
  return io;
}

test('a PR requires an unused numeric increase against a verified main release', async () => {
  const io = pullRequest();
  await validatePullRequest(io.pr, '1.9.10', io);
  for (const candidate of [version, '1.9.8', '1.9', '2.0.0-beta', '1.09.10']) {
    await assert.rejects(
      validatePullRequest(io.pr, candidate, io),
      /advance main|regression|numeric/,
    );
  }
  for (const mutate of [
    (input) => (input.pr.head.repo = { full_name: 'other/conventions' }),
    (input) => (input.publish.conclusion = 'skipped'),
    (input) => (input.tag.object.sha = older),
    (input) => (input.registry['dist-tags'].latest = '1.9.8'),
    (input) =>
      (input.registry.versions[version].dist.integrity = integrity.replaceAll(
        'A',
        'B',
      )),
    (input) => (input.registry.versions['1.9.10'] = {}),
    (input) => (input.tagged = true),
  ]) {
    const input = pullRequest();
    mutate(input);
    await assert.rejects(
      validatePullRequest(input.pr, '1.9.10', input),
      /this repository|Resume delivery|annotated release|pending release|integrity|Occupied/,
    );
  }
});
