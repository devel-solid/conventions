import assert from 'node:assert/strict';
import { report, requireCheckout } from '../../helpers/publisher.mjs';
import {
  requirePublication,
  verifyBase,
  components,
  increases,
  requireUnused,
  versionAt,
} from '../../helpers/release.mjs';
import { validate } from '../../helpers/candidate.mjs';
import { remoteTags } from '../../helpers/tags.mjs';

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
      requireUnused(version, data, tags.has(version));
      for (const prior of tags.keys()) increases(prior, version);
      return { kind, version, available: true };
    } catch (error) {
      return { kind, version, available: false, reason: error.message };
    }
  });
}

await report((args, io) => {
  const { sha, github, git } = io;
  assert.ok([1, 2].includes(args.length), 'Expected BASE [VERSION]');
  const [base, explicit] = args;
  assert.match(base, sha, 'Expected main SHA');
  requireCheckout(io);
  const { root, candidate } = validate(io.root);
  assert.equal(root, io.root);
  assert.equal(
    git(['rev-parse', '--is-shallow-repository']),
    'false',
    'Refresh incomplete history',
  );
  const { name } = candidate;
  const tags = remoteTags(git, base);
  const main = versionAt(base, git);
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
  const candidates = choices(main, data, tags, explicit);
  if (candidates.some((c) => c.kind === 'explicit' && !c.available))
    process.exitCode = 1;
  return {
    candidates,
    main: { sha: base, version: main },
    latest,
    versions: data.versions,
    tags: [...tags.keys()],
    release,
    branch: changes(git, fork, head),
    worktreeVersion: candidate.version,
    worktreeMatchesTarget:
      explicit === undefined ? undefined : candidate.version === explicit,
    staged: paths(git, ['diff', '--cached', '--name-only', '-z']),
    unstaged: paths(git, ['diff', '--name-only', '-z']),
    untracked: paths(git, ['ls-files', '--others', '--exclude-standard', '-z']),
  };
});
