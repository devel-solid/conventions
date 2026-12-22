import assert from 'node:assert/strict';
import test from 'node:test';
import { chmodSync, readFileSync, unlinkSync } from 'node:fs';
import { fixture } from '../../fixture.mjs';

const pnpm = JSON.parse(readFileSync('package.json', 'utf8')).engines.pnpm;
const config = 'git config --get core.hooksPath';
const hooks = 'git rev-parse --git-path hooks';
const install = 'pnpm ci --prod=false';
const activate = 'git config --local core.hooksPath .githooks';
const gate = 'pnpm run dev:check';

function checkout(t) {
  const { root, run, write } = fixture(t);
  write('pnpm-workspace.yaml', 'verifyDepsBeforeRun: error\n');
  const tools = {
    'git --version': 'git',
    'pnpm --version': pnpm,
    [config]: 1,
    [hooks]: ['hooks', '.githooks'],
    [install]: 0,
    [activate]: 0,
    [gate]: 0,
  };
  function setup(overrides = {}, version) {
    return run('dev:setup', [], {
      bootstrap: true,
      commands: { ...tools, ...overrides },
      env: { NODE_VERSION: version },
    });
  }
  return { root, run, write, setup };
}

test('setup bootstraps a missing installation, activates hooks and restores verification', (t) => {
  const { run, setup, write } = checkout(t);
  write('hooks/pre-push.sample', '');
  write(
    'scripts/commands/dev/check.mjs',
    "throw new Error('Unexpected gate execution');",
  );
  const stale = run('dev:check');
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
test('verify-tools checks both exact pins before installation', (t) => {
  const { run } = checkout(t);
  function verify(
    node = readFileSync('.nvmrc', 'utf8').trim(),
    version = pnpm,
  ) {
    return run('dev:verify-tools', [], {
      bootstrap: true,
      commands: { 'pnpm --version': version },
      env: { NODE_VERSION: node },
    });
  }
  assert.equal(verify().status, 0);
  assert.notEqual(verify('23.0.0').status, 0);
  assert.notEqual(verify(undefined, 'old').status, 0);
});

test('missing tools, custom hooks and unreadable configuration stop setup before installation', (t) => {
  const { setup, write, root } = checkout(t);
  const unsupported = setup({}, '23.0.0');
  assert.equal(unsupported.status, 2);
  assert.equal(unsupported.stdout, '');
  assert.match(unsupported.stderr, /Node.js/);
  function reject(options) {
    const { status, stdout, stderr } = setup(options);
    assert.notEqual(status, 0);
    assert.ok(stderr);
    assert.doesNotMatch(
      stdout,
      /pnpm ci|config --local|dev:check|Setup complete/,
    );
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
