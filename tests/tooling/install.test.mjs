// Resource test: checkout installer
import assert from 'node:assert/strict';
import test from 'node:test';
import { chmodSync, readFileSync, unlinkSync } from 'node:fs';
import { fixture } from './fixture.mjs';

const config = 'git config --get core.hooksPath';
const hooks = 'git rev-parse --git-path hooks';
const install = 'pnpm ci --prod=false';
const activate = 'git config --local core.hooksPath .githooks';
const gate = 'pnpm tools repository check';

function checkout(t) {
  const { root, run, write } = fixture(t, { installed: false });
  const pnpm = JSON.parse(readFileSync(root + '/package.json', 'utf8')).engines
    .pnpm;
  const pinned = readFileSync(root + '/.nvmrc', 'utf8').trim();
  const tools = {
    'git --version': 'git',
    'pnpm --version': pnpm,
    [config]: 1,
    [hooks]: ['hooks', '.githooks'],
    [install]: 0,
    [activate]: 0,
    [gate]: 0,
  };
  function setup(overrides = {}, version = pinned, args = []) {
    return run('./install', args, {
      commands: { ...tools, ...overrides },
      env: { NODE_VERSION: version },
    });
  }
  return { root, run, write, setup, pinned };
}

test('setup bootstraps a missing installation, activates hooks and restores verification', (t) => {
  const { run, setup, write } = checkout(t);
  write('hooks/pre-push.sample', '');
  const stale = run('tools', ['repository', 'check']);
  assert.match(stale.stdout + stale.stderr, /ERR_PNPM_VERIFY_DEPS_BEFORE_RUN/);
  for (const options of [{}, { [config]: '.githooks', [hooks]: '.githooks' }]) {
    const { status, stdout, stderr } = setup(options);
    assert.equal(status, 0, stderr);
    const calls = stdout.trim().split('\n');
    assert.match(calls.pop(), /Setup complete/);
    assert.deepEqual(calls, [
      'git --version',
      'pnpm --version',
      config,
      hooks,
      install,
      activate,
      hooks,
      gate,
    ]);
  }
});

test('setup rejects a different Node patch before calling any tools', (t) => {
  const { setup, pinned } = checkout(t);
  const [major, minor, patch] = pinned.split('.').map(Number);
  const wrongPatch = [major, minor, patch + 1].join('.');
  for (const version of [wrongPatch, '23.0.0']) {
    const unsupported = setup({}, version);
    assert.notEqual(unsupported.status, 0);
    assert.equal(unsupported.stdout, '');
    assert.match(unsupported.stderr, /pinned Node version in \.nvmrc/);
  }
});

test('missing tools, custom hooks and unreadable configuration stop setup before installation', (t) => {
  const { setup, write, root } = checkout(t);
  function reject(options) {
    const { status, stdout, stderr } = setup(options);
    assert.notEqual(status, 0);
    assert.ok(stderr);
    assert.doesNotMatch(stdout, /pnpm ci|config --local|check|Setup complete/);
  }
  for (const options of [
    { 'git --version': null },
    { 'pnpm --version': null },
    { 'pnpm --version': 'old' },
    { [config]: 'custom' },
  ])
    reject(options);
  write('hooks/pre-commit', '');
  reject();
  const hook = root + '/.githooks/pre-push';
  chmodSync(hook, 0o644);
  reject({ [hooks]: '.githooks' });
  unlinkSync(hook);
  reject({ [hooks]: '.githooks' });
});

test('setup preserves failure status and reports completed effects', (t) => {
  const { setup } = checkout(t);
  for (const [call, error, status, message] of [
    [config, 128, 128, /Unable to read/],
    [install, 7, 7, /configuration and checks were not run/],
    [install, null, 1, /configuration and checks were not run/],
    [activate, 128, 128, /Dependencies installed.*checks were not run/],
    [hooks, 'hooks', 2, /Dependencies installed.*Inactive/],
    [gate, 5, 5, /Dependencies installed and hook configured.*checks failed/],
  ]) {
    const result = setup({ [call]: error });
    assert.equal(result.status, status, result.stderr);
    assert.equal(result.stdout.trim().split('\n').at(-1), call);
    assert.match(result.stderr, message);
  }
});

test('CI verifies tools and installs only frozen development dependencies without lifecycle scripts', (t) => {
  const { setup, pinned } = checkout(t);
  const ci = 'pnpm ci --prod=false --ignore-scripts';
  const result = setup({ [ci]: 0 }, pinned, ['--ci']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split('\n'), [
    'git --version',
    'pnpm --version',
    ci,
  ]);
  for (const options of [
    { 'git --version': 1 },
    { 'pnpm --version': 'old' },
    { [ci]: 2 },
  ]) {
    const failure = setup(options, pinned, ['--ci']);
    assert.notEqual(failure.status, 0);
    assert.doesNotMatch(failure.stdout, /hooks|pnpm tools/);
  }
  for (const args of [['--other'], ['--ci', '--ci']]) {
    const invalid = setup({}, pinned, args);
    assert.notEqual(invalid.status, 0);
    assert.equal(invalid.stdout, '');
    assert.match(invalid.stderr, /Usage/);
  }
});
