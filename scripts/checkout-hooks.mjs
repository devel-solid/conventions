import * as fs from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

export function checkHooks(root, git, io = fs, allowSetup = false) {
  const project = resolve(root, '.githooks');
  const hook = resolve(project, 'pre-push');
  assert.ok(
    io.lstatSync(project).isDirectory() && io.lstatSync(hook).isFile(),
    'Expected regular .githooks/pre-push',
  );
  io.accessSync(hook, fs.constants.X_OK);
  const current = git(['rev-parse', '--git-path', 'hooks']);
  assert.ok(current, 'Cannot resolve Git hooks directory');
  const dir = resolve(root, current);
  if (dir === project) return;
  assert.ok(
    allowSetup,
    'Inactive project pre-push hook. Check checkout setup.',
  );
  let entries;
  try {
    entries = io.readdirSync(dir);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  assert.ok(
    entries.every((name) => name.endsWith('.sample')),
    'Existing custom hooks would be displaced',
  );
}
