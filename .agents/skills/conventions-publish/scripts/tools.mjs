import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  accessSync,
  constants,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PACKAGE_NAME } from '../../../../src/product.mjs';

export const repo = 'devel-solid/conventions';
export const origin = 'git@github.com:' + repo + '.git';
export const sha = /^[0-9a-f]{40}$/u;

function executable(file) {
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile() ? realpathSync(file) : null;
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code)) return null;
    throw error;
  }
}

export function tools(run = spawnSync) {
  function command(program, args, options = {}) {
    const result = run(program, args, {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      ...options,
      env: {
        ...process.env,
        GH_HOST: 'github.com',
        GH_REPO: repo,
        GH_PROMPT_DISABLED: '1',
        ...options.env,
      },
    });
    // Child output can contain credentials or private remote URLs.
    if (result.status !== 0) {
      const error = new Error(
        program + ' ' + args[0] + ' failed. Check access and prerequisites.',
      );
      error.retryable =
        program === 'gh' &&
        (result.error?.code === 'ETIMEDOUT' ||
          /HTTP 50[234]|connection reset|i\/o timeout|temporary failure in name resolution/iu.test(
            result.stderr ?? '',
          ));
      throw error;
    }
    return result.stdout?.trimEnd();
  }
  return {
    host: {
      path: process.env.PATH,
      executable,
      pnpm: (args, path) => command('pnpm', args, { env: { PATH: path } }),
      version: () => command('conventions', ['--version']),
    },
    git: (args, opts) => command('git', args, opts),
    gh: (args, opts) => command('gh', args, opts),
    pnpm: (args) =>
      command('pnpm', args, args[0] === 'run' ? { stdio: 'inherit' } : {}),
    node: process.versions.node,
    root: process.cwd(),
    read: (path) => readFileSync(path, 'utf8'),
  };
}

export function requireCheckout(io) {
  assert.equal(
    io.git(['rev-parse', '--show-toplevel']),
    io.root,
    'Run from the Git root',
  );
  for (const flags of [[], ['--push']]) {
    assert.equal(
      io.git(['remote', 'get-url', ...flags, '--all', 'origin']),
      origin,
      'Expected a single SSH origin for ' + repo,
    );
  }
  const pkg = JSON.parse(io.read('package.json'));
  assert.ok(
    pkg.name === PACKAGE_NAME &&
      !pkg.private &&
      !pkg.workspaces &&
      pkg.bin?.conventions === 'dist/cli.js',
    'Expected the public source package',
  );
  assert.equal(
    io.node,
    io.read('.nvmrc').trim(),
    'Use the pinned Node version',
  );
  assert.equal(
    io.pnpm(['--version']),
    pkg.engines.pnpm,
    'Use the pinned pnpm version',
  );
}

export async function cli(url, action) {
  if (!process.argv[1] || pathToFileURL(process.argv[1]).href !== url) return;
  try {
    console.log(JSON.stringify(await action(process.argv.slice(2), tools())));
  } catch (error) {
    console.error(
      error instanceof SyntaxError ? 'Invalid JSON evidence' : error.message,
    );
    process.exitCode = 1;
  }
}

export function access(io) {
  requireCheckout(io);
  io.gh(['auth', 'status', '--active', '--hostname', 'github.com']);
  const info = JSON.parse(
    io.gh([
      'repo',
      'view',
      '--json',
      'nameWithOwner,isArchived,viewerPermission,defaultBranchRef',
    ]),
  );
  assert.ok(
    info.nameWithOwner === repo &&
      info.isArchived === false &&
      ['WRITE', 'MAINTAIN', 'ADMIN'].includes(info.viewerPermission),
    'Expected write access to active ' + repo,
  );
  return info;
}
