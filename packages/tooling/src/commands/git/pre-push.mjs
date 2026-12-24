import { initializeCheckout } from '../../utils/bootstrap.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run } from '../../utils/run.mjs';

initializeCheckout();

const zero = '0'.repeat(40);
const lines = readFileSync(0, 'utf8').split('\n');
if (lines.at(-1) === '') lines.pop();
let hasContent = false;
for (const line of lines) {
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
  if (oid !== zero) hasContent = true;
}
if (hasContent) run('pnpm', ['run', 'check']);
