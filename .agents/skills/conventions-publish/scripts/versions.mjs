import assert from 'node:assert/strict';
import { cli, repo, requireCheckout, sha } from './tools.mjs';
import { requirePublication, verifyBase } from './base.mjs';
import { validate } from './check.mjs';
import { components, increases, requireUnused } from './release.mjs';
import { versionAt } from './check-version.mjs';

function remoteTags(git, base) {
  const refs = git([
    'ls-remote',
    '--refs',
    'origin',
    'refs/heads/main',
    'refs/tags/conventions-v*',
  ]);
  const tags = new Map();
  let main;
  for (const line of refs.split('\n')) {
    const [oid, ref] = line.split('\t');
    assert.match(oid, sha, 'Invalid remote revision');
    if (ref === 'refs/heads/main') main = oid;
    else {
      const match = /^refs\/tags\/conventions-v(.+)$/u.exec(ref);
      assert.ok(match, 'Unexpected release ref');
      tags.set(match[1], oid);
    }
  }
  assert.equal(main, base, 'Main moved. Refresh history and reassess scope.');
  return tags;
}

function changes(git, from, to) {
  const range = from + '..' + to;
  return {
    range,
    commits: git(['rev-list', range]).split('\n').filter(Boolean),
    paths: paths(git, ['diff', '--name-only', '-z', range]),
  };
}

function paths(git, args) {
  return git(args).split('\0').filter(Boolean);
}

function choices(main, data, tags, explicit) {
  const registry = {
    ...data,
    versions: Object.fromEntries(data.versions.map((v) => [v, true])),
  };
  const [major, minor, patch] = components(main);
  const options = {
    patch: [major, minor, patch + 1].join('.'),
    minor: [major, minor + 1, 0].join('.'),
    major: [major + 1, 0, 0].join('.'),
  };
  if (explicit !== undefined) options.explicit = explicit;
  return Object.entries(options).map(([kind, version]) => {
    try {
      assert.ok(increases(main, version), 'Candidate must advance main');
      requireUnused(version, registry, tags.has(version));
      for (const prior of tags.keys()) increases(prior, version);
      return { kind, version, available: true };
    } catch (error) {
      return { kind, version, available: false, reason: error.message };
    }
  });
}

export function diagnose(args, io) {
  assert.ok([1, 2].includes(args.length), 'Expected BASE [VERSION]');
  const [base, explicit] = args;
  assert.match(base, sha, 'Expected main SHA');
  requireCheckout(io);
  const { git } = io;
  const { root, candidate } = validate(io.root, {}, io.fs);
  assert.equal(root, io.root);
  assert.equal(
    git(['rev-parse', '--is-shallow-repository']),
    'false',
    'Refresh incomplete history',
  );
  const { name } = candidate;
  const tags = remoteTags(git, base);
  const main = versionAt(base, git);
  const github = (path) =>
    JSON.parse(io.gh(['api', 'repos/' + repo + '/' + path]));
  requirePublication(base, github);
  const data = JSON.parse(
    io.pnpm([
      'view',
      name,
      'name',
      'version',
      'versions',
      'dist-tags',
      'dist.integrity',
      '--json',
      '--registry',
      'https://registry.npmjs.org/',
    ]),
  );
  const latest = data['dist-tags']?.latest;
  const integrity = data['dist.integrity'] ?? data.dist?.integrity;
  assert.ok(
    data.name === name &&
      data.version === latest &&
      Array.isArray(data.versions) &&
      data.versions.includes(latest),
    'Incomplete npm release metadata',
  );
  const release = verifyBase(
    base,
    main,
    tags.get(main),
    latest,
    integrity,
    github,
  );
  const head = git(['rev-parse', 'HEAD']);
  assert.match(head, sha);
  const fork = git(['merge-base', base, head]);
  assert.match(fork, sha);
  return {
    candidates: choices(main, data, tags, explicit),
    main: { sha: base, version: main },
    latest,
    versions: data.versions,
    tags: [...tags.keys()],
    release,
    branch: changes(git, fork, head),
    worktreeVersion: candidate.version,
    staged: paths(git, ['diff', '--cached', '--name-only', '-z']),
    unstaged: paths(git, ['diff', '--name-only', '-z']),
    untracked: paths(git, ['ls-files', '--others', '--exclude-standard', '-z']),
  };
}

cli(import.meta.url, (args, io) => {
  const result = diagnose(args, io);
  if (result.candidates.some((c) => c.kind === 'explicit' && !c.available))
    process.exitCode = 1;
  return result;
});
