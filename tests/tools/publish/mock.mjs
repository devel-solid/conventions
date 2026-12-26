import child from 'node:child_process';
import timers from 'node:timers/promises';
import { syncBuiltinESMExports } from 'node:module';
import { appendFileSync, readFileSync, writeSync } from 'node:fs';
import assert from 'node:assert/strict';

const replies = JSON.parse(readFileSync('replies', 'utf8'));
const keys = Object.keys(replies).sort((a, b) => b.length - a.length);
let now = Date.now();
Date.now = () => now;
timers.setTimeout = async (ms) => {
  now += ms;
};
child.spawnSync = (program, args, options) => {
  const command = [program, ...args].join(' ');
  appendFileSync('calls', command + '\n');
  const key = keys.find((k) => command === k || command.startsWith(k + ' '));
  assert.ok(key, 'Unexpected command ' + command);
  let value = replies[key];
  if (value?.queue) value = value.queue.shift();
  if (value?.progress) {
    writeSync(options.stdio[1], value.progress);
    return { status: value.exitCode ?? 0 };
  }
  if (value === null) return { status: 1, stderr: 'private diagnostic' };
  return {
    status: 0,
    stdout: typeof value === 'string' ? value : JSON.stringify(value),
  };
};
syncBuiltinESMExports();
