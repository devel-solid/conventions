import test from 'node:test';
import assert from 'node:assert/strict';
import {
  access,
  tools,
  origin,
  repo,
} from '../../../../.agents/skills/conventions-publish/scripts/tools.mjs';
import { preflight } from '../../../../.agents/skills/conventions-publish/scripts/preflight.mjs';

function fixture(opts = {}) {
  const calls = [];
  const io = tools((cmd, args) => {
    const op = cmd + ' ' + args.slice(0, 2).join(' ');
    calls.push(op);
    if (op === opts.fail)
      return {
        status: 1,
        stderr: 'private diagnostic',
        stdout: 'private diagnostic',
      };
    let stdout = '';
    if (cmd === 'pnpm') stdout = '12.0.0';
    if (cmd === 'git') stdout = args[0] === 'remote' ? origin : '/root';
    if (op === 'gh repo view')
      stdout = JSON.stringify({
        nameWithOwner: repo,
        isArchived: false,
        viewerPermission: 'WRITE',
        ...opts.info,
      });
    return { status: 0, stdout };
  });
  return {
    ...io,
    calls,
    root: '/root',
    node: '24.0.0',
    read: (path) =>
      path === '.nvmrc'
        ? '24.0.0'
        : JSON.stringify({
            name: '@devel-solid/conventions',
            bin: { conventions: 'dist/cli.js' },
            engines: { pnpm: '12.0.0' },
          }),
  };
}

test('preflight rejects missing access without exposing command output', () => {
  assert.equal(access(fixture()).nameWithOwner, repo);
  for (const fail of ['gh auth status', 'gh repo view', 'pnpm --version']) {
    assert.throws(
      () => access(fixture({ fail })),
      (error) =>
        error.message.includes('failed') &&
        !error.message.includes('private diagnostic'),
    );
  }
  for (const info of [
    { viewerPermission: 'READ' },
    { isArchived: true },
    { nameWithOwner: 'other' },
  ])
    assert.throws(() => access(fixture({ info })), /write access/);
});

test('preflight rejects tool drift and unexpected push destinations before gh', () => {
  for (const override of [
    { node: '20.0.0' },
    { pnpm: () => '11' },
    {
      git: (args) =>
        args[0] === 'rev-parse'
          ? '/root'
          : args.includes('--push')
            ? 'other'
            : origin,
    },
  ]) {
    const io = fixture();
    assert.throws(() => access({ ...io, ...override }), /pinned|origin/);
    assert.equal(
      io.calls.some((call) => call.startsWith('gh')),
      false,
    );
  }
});

const base = 'a'.repeat(40),
  head = 'b'.repeat(40);
function delivery() {
  const io = fixture();
  const required = 'Conventions PR validation';
  const rule = {
    strict_required_status_checks_policy: true,
    required_status_checks: [{ context: required, integration_id: 15368 }],
  };
  const run = {
    headSha: head,
    conclusion: 'success',
    databaseId: 42,
    attempt: 1,
  };
  const pr = {
    number: 4,
    headRefName: 'topic',
    baseRefName: 'main',
    state: 'OPEN',
    isDraft: false,
    isCrossRepository: false,
    headRefOid: head,
    baseRefOid: base,
    mergeStateStatus: 'CLEAN',
    statusCheckRollup: [
      {
        name: required,
        conclusion: 'SUCCESS',
        detailsUrl: 'https://github.com/' + repo + '/actions/runs/42/job/3',
      },
    ],
  };
  const policy = { enforcement: 'active', bypass_actors: [] };
  const calls = [];
  const mock = {
    ...io,
    fs: {
      lstatSync: () => ({ isDirectory: () => true, isFile: () => true }),
      accessSync() {},
    },
    rule,
    pr,
    policy,
    run,
    calls,
    version: '1.1.0',
    git(args) {
      if (args[1] === '--git-path') return '.githooks';
      if (args[0] === 'branch') return 'topic';
      if (args[0] === 'ls-remote') return base + '\trefs/heads/main';
      if (args[0] === 'rev-parse' && args[1] === 'HEAD') return head;
      if (args[0] === 'show')
        return JSON.stringify({
          name: '@devel-solid/conventions',
          version: args[1].startsWith(head) ? mock.version : '1.0.0',
        });
      return io.git(args);
    },
    gh(args) {
      calls.push(args.slice(0, 2).join(' '));
      if (args[0] === 'api')
        return JSON.stringify(
          args[1].endsWith('main')
            ? [
                'deletion',
                'non_fast_forward',
                'pull_request',
                'required_status_checks',
              ].map((type) => ({ type, ruleset_id: 1, parameters: rule }))
            : policy,
        );
      if (args[0] === 'pr')
        return JSON.stringify(args[1] === 'list' ? [pr] : pr);
      if (args[0] === 'run') return JSON.stringify([run]);
      return io.gh(args);
    },
  };
  return mock;
}
const merge = ['merge', '4', base, head, '1.1.0'];
test('each phase reads each endpoint once and rechecks protection before merge', () => {
  const io = delivery();
  assert.equal(preflight(['start'], io).main, base);
  assert.equal(new Set(io.calls).size, io.calls.length);
  assert.equal(io.calls.length, 6);
  assert.equal(preflight(merge, io).run.attempt, 1);
  const second = io.calls.slice(6);
  assert.equal(second.length, 6);
  assert.equal(new Set(second).size, second.length);
  assert.ok(second.includes('repo view'));
  io.policy.bypass_actors.push({});
  assert.throws(() => preflight(merge, io), /bypassable/);
  io.rule.strict_required_status_checks_policy = false;
  assert.throws(() => preflight(merge, io), /strict/);
});
test('stale revisions, missing checks and mismatched attempts withhold merge', () => {
  for (const patch of [
    { number: 5 },
    { baseRefOid: head },
    { headRefOid: base },
    { statusCheckRollup: [] },
    { mergeStateStatus: 'BLOCKED' },
    { state: 'CLOSED' },
  ]) {
    const io = delivery();
    Object.assign(io.pr, patch);
    assert.throws(() => preflight(merge, io), /revisions|checks/);
  }
  const io = delivery();
  io.run.databaseId = 13;
  assert.throws(() => preflight(merge, io), /matching/);
});
test('merge requires the exact advancing release target', () => {
  const io = delivery();
  const missing = merge.slice(0, -1);
  assert.throws(() => preflight(missing, io), /VERSION/);
  assert.throws(() => preflight([...missing, '1.2.0'], io), /Expected release/);
  assert.equal(preflight(merge, io).version.after, '1.1.0');
  io.version = '1.0.0';
  assert.throws(() => preflight(merge, io), /advance main/);
});

test('preflight reports a missing project hook without configuring Git', () => {
  const io = delivery();
  const commands = [];
  const git = io.git;
  io.git = (args) => {
    commands.push(args[0]);
    return args[1] === '--git-path' ? '.git/hooks' : git(args);
  };
  assert.throws(() => preflight(['start'], io), /Inactive/);
  assert.ok(!commands.includes('config'));
});
