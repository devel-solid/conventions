import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';

export const base = 'a'.repeat(40),
  head = 'b'.repeat(40),
  merge = 'c'.repeat(40);
export const repo = 'devel-solid/conventions',
  name = '@' + repo,
  target = '1.1.0';
export const integrity = 'sha512-' + 'A'.repeat(86) + '==';

export function createRelease() {
  return ['4', base, head, target];
}

export function createRepository() {
  return {
    nameWithOwner: repo,
    isArchived: false,
    viewerPermission: 'WRITE',
    defaultBranchRef: { name: 'main' },
  };
}

export function publisher(t) {
  const { root, run, write } = fixture(t);
  const pkg = JSON.parse(readFileSync(root + '/package.json', 'utf8'));
  write('.nvmrc', process.versions.node);
  const tools = {
    'git rev-parse --show-toplevel': root,
    'git remote get-url': 'git@github.com:' + repo + '.git',
    'git rev-parse --git-path hooks': '.githooks',
    'git ls-remote --exit-code': base + '\trefs/heads/main',
    'git branch --show-current': 'topic',
    'git rev-parse HEAD': head,
    ['git show ' + base + ':package.json']: { private: true },
    ['git show ' + head + ':package.json']: { private: true },
    ['git show ' + merge + ':package.json']: { private: true },
    ['git show ' + base + ':packages/cli/package.json']: {
      name,
      version: '1.0.0',
    },
    'git show': { name, version: target },
    'git ls-tree': 'package.json\0packages/cli/package.json\0',
    ['pnpm --filter ' +
    name +
    ' --fail-if-no-match pkg get name version private license bin publishConfig --json']:
      {
        [name]: { name, version: target, bin: { conventions: 'cli.js' } },
      },
    'pnpm --version': pkg.engines.pnpm,
    'gh auth status': '',
    'gh repo view': createRepository(),
  };
  function invoke(command, args = [], responses = {}, error) {
    write('replies', JSON.stringify({ ...tools, ...responses }));
    write('calls', '');
    const { status, stdout, stderr } = run(
      'tooling',
      ['publish', command, ...args],
      {
        mock: import.meta.dirname + '/mock.mjs',
      },
    );
    const calls = readFileSync(root + '/calls', 'utf8')
      .trimEnd()
      .split('\n');
    for (const call of calls) {
      assert.doesNotMatch(call, /^conventions(?: |$)/);
      assert.doesNotMatch(call, /^pnpm .*?(?:--global|-g)(?: |$)/);
    }
    assert.doesNotMatch(stderr, /Unexpected command|private diagnostic/);
    assert.equal(status, error ? 1 : 0, command + ' ' + stderr);
    if (error) assert.match(stderr, error);
    return { calls, result: stdout ? JSON.parse(stdout) : undefined, stderr };
  }
  return { root, write, invoke };
}
