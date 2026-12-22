import assert from 'node:assert/strict';
import child from 'node:child_process';
import timers from 'node:timers/promises';
import { appendFileSync, readFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const data = JSON.parse(readFileSync('responses', 'utf8'));
const record = (...args) =>
  appendFileSync('calls', JSON.stringify(args) + '\n');
child.execFileSync = (program, args, options) => {
  record(program, ...args);
  const key = [program, ...args].join(' ');
  if (program === 'pnpm' && args[0] === 'view') {
    assert.equal(options.timeout, 20000);
    assert.equal(options.env.PNPM_CONFIG_FETCH_RETRIES, '0');
    assert.equal(options.env.PNPM_CONFIG_FETCH_TIMEOUT, '15000');
    const code = data.errors?.shift();
    if (code)
      throw Object.assign(new Error(), {
        stdout: JSON.stringify({ error: { code } }),
      });
  }
  if (key.startsWith('git -c ') && data.tag) return '';
  if (key.startsWith('git push ') && data.tag) {
    data.list = data.tag;
    return '';
  }
  if (key.startsWith('git ls-remote ')) return data.list ?? '';
  assert.ok(Object.hasOwn(data, key), 'Unexpected call: ' + key);
  const response = data[key];
  return typeof response === 'string' ? response : JSON.stringify(response);
};
child.spawnSync = (program, args) => {
  record(program, ...args);
  assert.equal(program, 'pnpm');
  assert.equal(args[0], 'publish');
  return data.publish;
};
timers.setTimeout = async (ms) => record('wait', ms);
globalThis.fetch = async (url, options) => {
  record('fetch', url);
  assert.equal(options.redirect, 'error');
  if (url.endsWith('.tgz'))
    return new Response(data.archive, {
      status: data.statuses?.shift() ?? 200,
    });
  assert.equal(url, 'https://registry.npmjs.org/@devel-solid%2fconventions');
  return Response.json(data.registry);
};
syncBuiltinESMExports();
