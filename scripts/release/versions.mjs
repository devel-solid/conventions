import { readArgs, usage } from '../utils/arguments.mjs';
import { releaseState, requireAvailable } from '../utils/publication.mjs';
import assert from 'node:assert/strict';
import { report, requireCheckout } from '../utils/publisher.mjs';
import { checkVersion, components } from '../utils/release.mjs';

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
      requireAvailable(main, data, tags, version);
      return { kind, version, available: true };
    } catch (error) {
      return { kind, version, available: false, reason: error.message };
    }
  });
}

async function versions(io, { base, explicit, revision }) {
  const { sha, git } = io;
  assert.match(base, sha, 'Expected main SHA');
  if (revision !== undefined) assert.match(revision, sha, 'Expected head SHA');
  const candidate = requireCheckout(io);
  const { main, tags, recovery, data, latest, release } = await releaseState(
    io,
    base,
    candidate.name,
  );
  const head = git(['rev-parse', 'HEAD']);
  assert.match(head, sha);
  let committed;
  if (revision) {
    assert.equal(head, revision, 'HEAD moved. Reassess scope.');
    committed = checkVersion({ base, head, target: explicit }, git);
  }
  const fork = git(['merge-base', base, head]);
  assert.match(fork, sha);
  const candidates = choices(main, data, tags, explicit);
  if (candidates.some((c) => c.kind === 'explicit' && !c.available))
    process.exitCode = 1;
  return {
    candidates,
    committed,
    main: { sha: base, version: main },
    latest,
    versions: data.versions,
    tags: [...tags.keys()],
    release,
    recovery,
    branch: changes(git, fork, head),
    worktreeVersion: candidate.version,
    worktreeMatchesTarget:
      explicit === undefined ? undefined : candidate.version === explicit,
    staged: paths(git, ['diff', '--cached', '--name-only', '-z']),
    unstaged: paths(git, ['diff', '--name-only', '-z']),
    untracked: paths(git, ['ls-files', '--others', '--exclude-standard', '-z']),
  };
}

const {
  positionals: [base, explicit],
  values: { head },
} = readArgs(2, { head: { type: 'string' } }, 1);
if (head !== undefined && explicit === undefined)
  usage('--head requires a target version');
await report(versions, { base, explicit, revision: head });
