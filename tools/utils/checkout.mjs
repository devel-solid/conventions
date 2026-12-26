import { execFileSync, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

export function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
}

export function checkHooks(root, git, allowSetup = false) {
  const project = resolve(root, '.githooks');
  const hook = resolve(project, 'pre-push');
  assert.ok(
    fs.lstatSync(project).isDirectory() && fs.lstatSync(hook).isFile(),
    'Expected regular .githooks/pre-push',
  );
  fs.accessSync(hook, fs.constants.X_OK);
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
    entries = fs.readdirSync(dir);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  assert.ok(
    entries.every((name) => name.endsWith('.sample')),
    'Existing custom hooks would be displaced',
  );
}

export function checkNode() {
  assert.equal(
    process.versions.node,
    fs.readFileSync('.nvmrc', 'utf8').trim(),
    'Use the pinned Node version in .nvmrc.',
  );
}

export function checkPnpm(
  expected = JSON.parse(fs.readFileSync('package.json', 'utf8')).engines.pnpm,
) {
  const result = spawnSync('pnpm', ['--version'], { encoding: 'utf8' });
  if (result.status !== 0)
    throw new Error(`pnpm --version failed. Use the pinned pnpm@${expected}.`);
  if (result.stdout.trim() !== expected)
    throw new Error(
      `Unexpected pnpm version. Use the pinned pnpm@${expected}.`,
    );
}
