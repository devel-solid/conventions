import assert from 'node:assert/strict';
import { repo, requireCheckout } from '../../../../scripts/delivery-tools.mjs';
export {
  cli,
  origin,
  repo,
  requireCheckout,
  sha,
  tools,
} from '../../../../scripts/delivery-tools.mjs';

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
