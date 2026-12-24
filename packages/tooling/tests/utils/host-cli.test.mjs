import assert from 'node:assert/strict';
import test from 'node:test';
import { updateHost } from '../../src/utils/host-cli.mjs';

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

test('refuse foreign launchers and unmanaged installations before invoking add', () => {
  const host = fixture();
  host.files.set('/node/bin/conventions', '/other/conventions');
  assert.match(updateHost(target, host).reason, /takes precedence/);
  host.files.delete('/node/bin/conventions');
  host.installed = undefined;
  assert.match(updateHost(target, host).reason, /Unrecognized/);
  assert.ok(host.calls.every(({ args }) => args[0] !== 'add'));
});

test('a missing original PATH or newer installed package prevents an update', () => {
  const host = fixture();
  host.installed = '2.1.0';
  host.version = () => '2.0.0';
  assert.match(updateHost(target, host).reason, /newer/);
  assert.ok(host.calls.every(({ args }) => args[0] !== 'add'));
  host.path = '';
  assert.match(updateHost(target, host).reason, /CONVENTIONS_HOST_PATH/);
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
