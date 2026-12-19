import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { checkVersion } from './check-version.mjs';
import { cli, requireCheckout } from './tools.mjs';
import { join } from 'node:path';
import { evidence, committed } from '../../../../scripts/push-evidence.mjs';
import { checkHooks } from '../../../../scripts/checkout-hooks.mjs';

export function validate(args, io) {
  const [mode, ...versions] = args;
  assert.ok(
    ['preview', 'local', 'check'].includes(mode) &&
      [1, 2].includes(versions.length),
    'Expected preview, local or check BASE [VERSION]',
  );
  requireCheckout(io);
  const version = checkVersion(
    [versions[0], 'worktree', ...versions.slice(1)],
    io.git,
    io.fs ?? fs,
  );
  if (mode === 'preview') return { mode, version };
  io.pnpm(['run', 'dogfood']);
  const before = io.snapshot();
  io.pnpm(['run', 'check']);
  assert.deepEqual(
    io.snapshot(),
    before,
    'Candidate changed during validation',
  );
  return {
    mode,
    version,
    tree: before.tree,
    ...(mode === 'check' ? { receipt: io.issue({ ...before, versions }) } : {}),
  };
}

export function snapshot(io, disk = fs) {
  const { git, root } = io;
  const ref = git(['symbolic-ref', 'HEAD']);
  assert.ok(ref.startsWith('refs/heads/'), 'Expected a local branch');
  const destination = git(['remote', 'get-url', '--push', '--all', 'origin']);
  const temp = disk.mkdtempSync(
    join(git(['rev-parse', '--absolute-git-dir']), 'candidate-'),
  );
  try {
    const env = { GIT_INDEX_FILE: join(temp, 'index') };
    const start = git(['rev-parse', 'HEAD']);
    git(['read-tree', start], { env });
    git(['add', '--all', '--', '.'], { env });
    const tree = git(['write-tree'], { env });
    return { root, ref, destination, tree, start };
  } finally {
    disk.rmSync(temp, { recursive: true, force: true });
  }
}

export function push(id, head, io, store) {
  const checked = store.take(id);
  const { git } = io;
  requireCheckout(io);
  checkHooks(io.root, git, io.fs);
  committed(git, checked, head);
  assert.notEqual(checked.ref, 'refs/heads/main', 'Never push main');
  git(['merge-base', '--is-ancestor', checked.start, head]);
  const [base, ...target] = checked.versions;
  assert.equal(
    git(['ls-remote', '--exit-code', 'origin', 'refs/heads/main']).split(
      '\t',
    )[0],
    base,
    'Main moved. Reassess the candidate.',
  );
  const version = checkVersion([base, head, ...target], git);
  const ticket = store.issue({ ...checked, head });
  try {
    git(['push', '--set-upstream', 'origin', checked.ref + ':' + checked.ref], {
      stdio: 'inherit',
      env: { CONVENTIONS_PUSH: ticket },
    });
    return { head, version };
  } finally {
    store.discard(ticket);
  }
}

cli(import.meta.url, (args, io) => {
  const store = evidence(io.git);
  if (args[0] === 'push') {
    assert.equal(args.length, 3, 'Expected push RECEIPT HEAD');
    return push(args[1], args[2], io, store);
  }
  if (args[0] === 'discard' && args.length === 2) {
    store.discard(args[1]);
    return { discarded: true };
  }
  if (args[0] === 'check') checkHooks(io.root, io.git);
  return validate(args, {
    ...io,
    snapshot: () => snapshot(io),
    issue: store.issue,
  });
});
