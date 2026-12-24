import assert from 'node:assert/strict';
import { report, revisions } from '../../utils/publisher.mjs';
import { deliveryAccess } from '../../utils/preflight.mjs';

function start(args, io) {
  assert.equal(args.length, 0, 'Expected no arguments');
  const info = deliveryAccess(io);
  const { repo, runFields, prFields } = io;
  const { branch, main } = revisions(io);
  const filter = branch && branch !== 'main' ? ['--head', branch] : [];
  const pulls = io.ghJson([
    'pr',
    'list',
    '--state',
    'all',
    '--base',
    'main',
    ...filter,
    '--limit',
    '5',
    '--json',
    prFields,
  ]);
  const runs = io.ghJson([
    'run',
    'list',
    '--branch',
    branch || 'main',
    '--limit',
    '3',
    '--json',
    runFields,
  ]);
  return {
    repo,
    permission: info.viewerPermission,
    main,
    branch,
    pulls,
    runs,
  };
}

export function run(args) {
  return report(args, start);
}
