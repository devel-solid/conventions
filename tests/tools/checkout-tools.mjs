import assert from 'node:assert/strict';
import child from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const { NODE_VERSION, COMMANDS } = process.env;
if (NODE_VERSION)
  Object.defineProperty(process.versions, 'node', { value: NODE_VERSION });
const commands = JSON.parse(COMMANDS);
child.spawnSync = (file, args, options) => {
  assert.equal(process.cwd(), process.env.INIT_CWD);
  const name = [file, ...args].join(' ');
  console.log(name);
  assert.ok(Object.hasOwn(commands, name), 'Unexpected call ' + name);
  if (name === 'pnpm tools repository check')
    assert.ok(
      !Object.keys(options.env).some((k) => /verify_deps_before_run/i.test(k)),
    );
  const result = commands[name];
  const value = Array.isArray(result) ? result.shift() : result;
  return typeof value === 'string'
    ? { stdout: value, status: 0 }
    : { status: value };
};
child.execFileSync = (...args) => {
  const { status, stdout } = child.spawnSync(...args);
  if (status !== 0) throw Object.assign(new Error('Tool failed'), { status });
  return stdout;
};
syncBuiltinESMExports();
