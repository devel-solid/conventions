import { checkNode, checkPnpm } from './checkout.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { PACKAGE_NAME } from '../../src/cli/helpers/product.mjs';

const repo = 'devel-solid/conventions';
const origin = 'git@github.com:' + repo + '.git';
const sha = /^[0-9a-f]{40}$/u;

function tools() {
  const path = process.env.CONVENTIONS_HOST_PATH;
  function command(program, args, options = {}) {
    const result = spawnSync(program, args, {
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
  const gh = (args, opts) => command('gh', args, opts);
  const ghJson = (args, opts) => JSON.parse(gh(args, opts));
  return {
    repo,
    sha,
    required: 'Conventions PR validation',
    runFields: 'databaseId,attempt,headSha,conclusion,status,url',
    prFields:
      'number,baseRefName,headRefName,headRefOid,baseRefOid,state,isCrossRepository,mergeCommit,url',
    host: {
      path,
      pnpm: (args, path) => command('pnpm', args, { env: { PATH: path } }),
      version: () =>
        command('conventions', ['--version'], { env: { PATH: path } }),
    },
    git: (args) => command('git', args),
    gh,
    ghJson,
    github: (path) => ghJson(['api', `repos/${repo}/${path}`]),
    pnpm: (args) =>
      command(
        'pnpm',
        args,
        args[0] === 'run' ? { stdio: ['ignore', 2, 2] } : {},
      ),
    root: process.cwd(),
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
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.ok(
    pkg.name === PACKAGE_NAME &&
      !pkg.private &&
      !pkg.workspaces &&
      pkg.bin?.conventions === 'dist/cli.js',
    'Expected the public source package',
  );
  checkNode();
  checkPnpm(pkg.engines.pnpm);
}

export async function report(action) {
  const result = await action(process.argv.slice(2), tools());
  if (result.host?.status === 'failed')
    throw new Error(
      JSON.stringify({ ...result, resume: 'Retry local CLI update only' }),
    );
  console.log(JSON.stringify(result));
}

export function revisions(io) {
  const { sha } = io;
  const branch = io.git(['branch', '--show-current']);
  const main = io
    .git(['ls-remote', '--exit-code', 'origin', 'refs/heads/main'])
    .split('\t')[0];
  assert.match(main, sha, 'Missing main SHA');
  return { branch, main };
}
