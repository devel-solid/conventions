import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { committed, evidence } from './push-evidence.mjs';

const zero = '0'.repeat(40);
function parse(line) {
  const parts = line.split(' ');
  const [local, oid, remote, previous] = parts;
  assert.ok(
    parts.length === 4 &&
      local &&
      remote.startsWith('refs/') &&
      /^[a-f0-9]{40}$/u.test(oid) &&
      /^[a-f0-9]{40}$/u.test(previous) &&
      (oid === zero) === (local === '(delete)') &&
      !(oid === zero && previous === zero),
    'Invalid pre-push update',
  );
  return { local, oid, remote };
}

export function prePush(input, [name, url], ticket, io) {
  // Git also invokes the hook when all requested refs are up to date.
  if (input === '' && ticket === undefined) return;
  const updates = input.trimEnd().split('\n').map(parse);
  if (ticket !== undefined) {
    const receipt = io.take(ticket);
    assert.ok(
      updates.length === 1 && name === 'origin' && url === receipt.destination,
      'Unexpected push destination or updates',
    );
    const [{ local, remote, oid }] = updates;
    assert.ok(
      local === receipt.ref &&
        remote === receipt.ref &&
        oid === receipt.head &&
        oid !== zero,
      'Unexpected outgoing revision',
    );
    committed(io.git, receipt, oid);
    return;
  }
  if (updates.some((update) => update.oid !== zero)) io.check();
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    const git = (args) =>
      execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
    prePush(
      readFileSync(0, 'utf8'),
      process.argv.slice(2),
      process.env.CONVENTIONS_PUSH,
      {
        git,
        take: (id) => evidence(git).take(id),
        check: () =>
          execFileSync('pnpm', ['run', 'check'], { stdio: 'inherit' }),
      },
    );
  } catch (error) {
    console.error('Pre-push validation failed.', error.message);
    process.exitCode = 1;
  }
}
