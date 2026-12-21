import assert from 'node:assert/strict';
import { lstatSync, readFileSync } from 'node:fs';
import { cli, sha } from './tools.mjs';
import { increases } from './release.mjs';
import { PACKAGE_NAME } from '../../../../src/product.mjs';

export function versionAt(revision, git, io) {
  let source;
  if (revision === 'worktree') {
    assert.ok(io.lstatSync('package.json').isFile(), 'Unsafe package.json');
    source = io.readFileSync('package.json', 'utf8');
  } else {
    assert.match(revision, sha, 'Expected a full commit SHA');
    source = git(['show', revision + ':package.json']);
  }
  const pkg = JSON.parse(source);
  assert.equal(pkg?.name, PACKAGE_NAME, 'Unexpected package.json identity');
  return pkg.version;
}

export function checkVersion(args, git, io) {
  const [base, head, target] = args;
  assert.ok(args.length === 3 && target, 'Expected BASE HEAD VERSION');
  assert.notEqual(base, 'worktree', 'Expected the main commit');
  const before = versionAt(base, git, io);
  const after = versionAt(head, git, io);
  assert.ok(increases(before, after), 'Release must advance main');
  assert.equal(after, target, `Expected release ${target}, found ${after}`);
  return { base, head, before, after };
}

cli(import.meta.url, (args, io) =>
  checkVersion(args, io.git, { lstatSync, readFileSync }),
);
