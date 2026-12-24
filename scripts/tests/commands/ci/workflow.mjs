import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from '../../fixture.mjs';
import { integrityOf } from '../../../helpers/ci.mjs';

export const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
export const version = '1.0.2',
  prior = '1.0.1',
  name = pkg.name;
export const base = 'a'.repeat(40),
  tree = 'b'.repeat(40),
  head = 'c'.repeat(40),
  oid = 'd'.repeat(40),
  commit = 'e'.repeat(40);
const repository = 'devel-solid/conventions',
  repo = { full_name: repository };
export const archive = 'inspected tarball',
  integrity = integrityOf(archive);
export const digest = (bytes) =>
  createHash('sha256').update(bytes).digest('hex');
export const evidence = {
  pr: 32,
  base,
  head,
  tree,
  runId: 42,
  attempt: 2,
  artifactId: 99,
  digest: 'sha256:' + digest(archive),
};
export const selected = { ...evidence, integrity };
const ref = 'refs/heads/main';
export const push = { ref, before: base, after: commit, forced: false };
export const pr = {
  number: 32,
  base: { ref: 'main', sha: base, repo },
  head: { repo, sha: head },
  merge_commit_sha: commit,
  merged_at: '2026-11-21',
};
export const registry = {
  name,
  versions: { [prior]: { dist: { integrity } } },
  'dist-tags': { latest: prior },
};
export const url = 'https://registry.npmjs.org/';

export const tag = 'conventions-v' + version,
  listing = oid + '\trefs/tags/' + tag;
export const message = `Conventions ${version}\n\nIntegrity: ${integrity}\nRelease: ${JSON.stringify(evidence)}`;
const annotation = `object ${commit}\ntype commit\ntag ${tag}\ntagger Bot\n\n${message}`;
const readTag = 'git cat-file tag ' + oid;
export const tagged = { list: listing, [readTag]: annotation };
export const mismatchedTag = {
  ...tagged,
  [readTag]: annotation.replace(head, base),
};
export const api = 'gh api repos/' + repository + '/';

export function workflow(t, installed = false) {
  const { run, write, root } = fixture(t);
  if (!installed) {
    renameSync(join(root, 'node_modules'), join(root, 'unused'));
    write('pnpm-workspace.yaml', 'verifyDepsBeforeRun: error\n');
  }
  const read = (file) => readFileSync(join(root, file), 'utf8').trim();
  function invoke(command, options = {}, failure = false) {
    const {
      env,
      event = push,
      data,
      release = version,
      manifest = pkg,
    } = options;
    write(
      'package.json',
      JSON.stringify({ ...manifest, scripts: pkg.scripts, version: release }),
    );
    write('event', JSON.stringify(event));
    for (const file of ['output', 'env', 'calls']) write(file, '');
    write(
      'responses',
      JSON.stringify({
        'git rev-parse HEAD': commit,
        'git rev-parse HEAD^{tree}': tree,
        ['git show ' + commit + ':package.json']: { name, version: release },
        ['git show ' + base + ':package.json']: { name, version: prior },
        ['git merge-base --is-ancestor ' + base + ' ' + commit]: '',
        registry,
        archive,
        ...data,
      }),
    );
    const result = run('ci:' + command, [], {
      bootstrap: command !== 'inspect',
      mock: join(import.meta.dirname, 'tools.mjs'),
      env: {
        GITHUB_EVENT_PATH: 'event',
        GITHUB_ENV: 'env',
        GITHUB_OUTPUT: 'output',
        GITHUB_STEP_SUMMARY: 'summary',
        GITHUB_REPOSITORY: repository,
        GITHUB_EVENT_NAME: 'push',
        GITHUB_REF: ref,
        GITHUB_REF_PROTECTED: 'true',
        GITHUB_SHA: commit,
        GITHUB_RUN_ATTEMPT: '1',
        GITHUB_RUN_ID: '12',
        RUNNER_TEMP: root,
        PR_ARTIFACT: JSON.stringify(selected),
        RELEASE_VERSION: release,
        RELEASE_INTEGRITY: integrity,
        PNPM_CONFIG_REGISTRY: url,
        ...env,
      },
    });
    assert.ifError(result.error);
    assert.equal(result.status, failure ? 1 : 0, command + ' ' + result.stderr);
    const calls = read('calls')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    return { ...result, output: read('output'), exports: read('env'), calls };
  }
  return { invoke, write, root };
}
