import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { increases } from '../../../../scripts/package-version.mjs';
import { PACKAGE_NAME } from '../../../../src/product.mjs';

function versionAt(revision, git, io) {
  let source;
  if (revision === 'worktree') {
    assert.ok(io.lstatSync('package.json').isFile(), 'Unsafe package.json');
    source = io.readFileSync('package.json', 'utf8');
  } else {
    assert.match(revision, /^[0-9a-f]{40}$/u, 'Expected a full commit SHA');
    source = git(['show', revision + ':package.json']);
  }
  return manifestVersion(source);
}

function manifestVersion(source) {
  const pkg = JSON.parse(source);
  assert.equal(pkg?.name, PACKAGE_NAME, 'Unexpected package.json identity');
  return pkg.version;
}

export function checkVersion(args, git, io) {
  const [base, head, target] = args;
  assert.ok(
    args.length === 2 || args.length === 3,
    'Expected base, head and optional release version',
  );
  assert.notEqual(base, 'worktree', 'Expected the main commit');
  const before = versionAt(base, git, io);
  const after = versionAt(head, git, io);
  const changed = increases(before, after);
  if (args.length === 2) {
    assert.ok(!changed, `Integration would publish: ${before} -> ${after}`);
    if (head === 'worktree') {
      const staged = manifestVersion(git(['show', ':package.json']));
      assert.equal(staged, before, 'Staged version differs from main');
    }
  } else {
    assert.ok(changed, 'Release must advance main');
    assert.equal(after, target, `Expected release ${target}, found ${after}`);
  }
  return { base, head, before, after };
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    const git = (args) => execFileSync('git', args, { encoding: 'utf8' });
    console.log(
      JSON.stringify(
        checkVersion(process.argv.slice(2), git, { lstatSync, readFileSync }),
      ),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
