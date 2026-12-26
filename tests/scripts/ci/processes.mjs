import assert from 'node:assert/strict';
import child from 'node:child_process';
import timers from 'node:timers/promises';
import { appendFileSync, readFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const data = JSON.parse(
  readFileSync(process.env.INIT_CWD + '/responses', 'utf8'),
);
const record = (...args) =>
  appendFileSync('calls', JSON.stringify(args) + '\n');
child.execFileSync = (program, args) => {
  record(program, ...args);
  const key = [program, ...args].join(' ');
  if (key.startsWith('git -c ') && data.tag) return '';
  if (key.startsWith('git push ') && data.tag) {
    data.list = data.tag;
    return '';
  }
  if (key.startsWith('git ls-remote ')) return data.list ?? '';
  assert.ok(Object.hasOwn(data, key), 'Unexpected call: ' + key);
  const response = data[key];
  if (response?.exitCode)
    throw Object.assign(new Error('Inspection failed'), {
      status: response.exitCode,
    });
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
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(options.cache, 'no-store');
  if (url.endsWith('.tgz'))
    return new Response(data.archive, {
      status: data.statuses?.shift() ?? 200,
    });
  assert.equal(url, 'https://registry.npmjs.org/@devel-solid%2fconventions');
  const status = data.errors?.shift() ?? 200;
  if (typeof status === 'string')
    throw new Error('Transport error', { cause: { code: status } });
  return Response.json(data.registryReads?.shift() ?? data.registry, {
    status,
  });
};
syncBuiltinESMExports();
