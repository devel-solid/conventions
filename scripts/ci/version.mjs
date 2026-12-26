import { readArgs } from '../utils/arguments.mjs';
import { requirePublication, verifyBase } from '../utils/publication.mjs';
import assert from 'node:assert/strict';
import { workflow } from '../utils/ci.mjs';
import { registryState } from '../utils/registry.mjs';
import { releaseTag } from '../utils/tags.mjs';
import { increases, requireUnused, versionAt } from '../utils/release.mjs';

readArgs();
const { env, event, candidate, git, github, output } = workflow();
const { version } = candidate;
assert.equal(env.GITHUB_EVENT_NAME, 'pull_request');
const pr = event.pull_request,
  repo = 'devel-solid/conventions';
assert.equal(pr.base.ref, 'main');
assert.equal(pr.base.repo.full_name, repo);
assert.equal(
  pr.head.repo.full_name,
  repo,
  'Release branches must belong to this repository',
);
const base = pr.base.sha;
const main = versionAt(base, git);
assert.ok(increases(main, version), 'Release must advance main');
const recovery = await requirePublication(base, github, git);
if (recovery) console.log('Reverified published base', recovery);
const registry = await registryState();
const oid = git(['rev-parse', 'refs/tags/' + releaseTag(main)]);
verifyBase(
  base,
  main,
  oid,
  registry['dist-tags']?.latest,
  registry.versions?.[main]?.dist?.integrity,
  github,
);
const tag = git(['tag', '--list', releaseTag(version)]);
requireUnused(version, registry, Boolean(tag));
output('RELEASE_VERSION', version, env.GITHUB_ENV);
