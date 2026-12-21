import assert from 'node:assert/strict';
import test from 'node:test';
import {
  inspectHost,
  updateHost,
} from '../../../../.agents/skills/conventions-publish/scripts/host-cli.mjs';

const launcher = '/global/bin/conventions';
const name = '@devel-solid/conventions';

function fixture() {
  const files = new Map([[launcher, launcher]]);
  return {
    path: '/node/bin:/global/bin',
    files,
    calls: [],
    installed: '2.0.0',
    executable: (path) => files.get(path) ?? null,
    version() {
      return this.installed;
    },
    pnpm(args, path) {
      this.calls.push({ args, path });
      if (args[0] === 'bin') return '/global/bin';
      if (args[0] === 'list')
        return JSON.stringify([
          { dependencies: { [name]: { version: this.installed } } },
        ]);
      assert.equal(args[0], 'add');
      this.installed = args[2].split('@').at(-1);
      files.set(launcher, launcher);
      this.afterInstall?.();
    },
  };
}

test('resolve the global pnpm launcher directly and through a Node symlink', () => {
  const host = fixture();
  assert.equal(inspectHost(host).executable, launcher);
  host.path = '/node/bin';
  host.files.set('/node/bin/conventions', launcher);
  assert.deepEqual(inspectHost(host), {
    executable: launcher,
    pnpmPath: '/node/bin:/global/bin',
    installed: '2.0.0',
  });
  assert.equal(host.path, '/node/bin');
  assert.ok(host.calls.every(({ path }) => path === '/node/bin:/global/bin'));
});

test('distinguish a missing command from a foreign executable or unmanaged launcher', () => {
  const host = fixture();
  host.files.clear();
  host.installed = undefined;
  assert.equal(inspectHost(host).executable, null);
  host.files.set('/node/bin/conventions', '/other/conventions');
  assert.throws(() => inspectHost(host), /takes precedence/);
  host.files.delete('/node/bin/conventions');
  host.files.set(launcher, launcher);
  assert.throws(() => inspectHost(host), /Unrecognized/);
  assert.ok(host.calls.every(({ args }) => args[0] !== 'add'));
});

const target = '2.0.2';
test('install only the verified public package and confirm the original command', () => {
  const host = fixture();
  host.path = '/node/bin';
  host.files.set('/node/bin/conventions', launcher);
  assert.deepEqual(updateHost(target, host), {
    status: 'updated',
    target,
    executable: launcher,
    observed: target,
  });
  assert.deepEqual(
    host.calls.filter(({ args }) => args[0] === 'add'),
    [
      {
        args: [
          'add',
          '--global',
          name + '@' + target,
          '--registry',
          'https://registry.npmjs.org/',
        ],
        path: '/node/bin:/global/bin',
      },
    ],
  );
  assert.equal(host.path, '/node/bin');
  assert.equal(updateHost(target, host).status, 'current');
  host.installed = '2.0.10';
  assert.equal(updateHost(target, host).status, 'superseded');
  assert.equal(host.calls.filter(({ args }) => args[0] === 'add').length, 1);
});

test('install when absent and report a missing or shadowed command after installation', () => {
  const host = fixture();
  host.files.clear();
  host.installed = undefined;
  assert.equal(updateHost(target, host).status, 'updated');
  for (const replacement of [null, '/foreign/conventions']) {
    const host = fixture();
    host.path = '/node/bin';
    host.files.set('/node/bin/conventions', launcher);
    host.afterInstall = () =>
      host.files.set('/node/bin/conventions', replacement);
    const result = updateHost(target, host);
    assert.equal(result.status, 'failed');
    assert.equal(result.executable, replacement);
    assert.match(
      result.reason,
      replacement ? /takes precedence/ : /missing from PATH/,
    );
  }
});

test('a stale active version or a failed install leaves the local update incomplete', () => {
  const host = fixture();
  host.version = () => '2.0.0';
  const stale = updateHost(target, host);
  assert.equal(stale.status, 'failed');
  assert.equal(stale.observed, '2.0.0');
  assert.equal(stale.executable, launcher);
  host.afterInstall = () => {
    throw new Error('pnpm add failed');
  };
  const failed = updateHost(target, host);
  assert.equal(failed.status, 'failed');
  assert.match(failed.reason, /pnpm add failed/);
  assert.equal(failed.target, target);
});
