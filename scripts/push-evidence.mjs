import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import { join } from 'node:path';

export function evidence(git, io = fs, now = Date.now) {
  const dir = git(['rev-parse', '--absolute-git-dir']);
  const path = (id) => {
    assert.match(id, /^[a-f0-9-]{36}$/u, 'Invalid validation reference');
    return join(dir, 'conventions-check-' + id);
  };
  function discard(id) {
    try {
      io.unlinkSync(path(id));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  return {
    issue(data) {
      const id = randomUUID();
      io.writeFileSync(path(id), JSON.stringify({ ...data, created: now() }), {
        encoding: 'utf8',
        mode: 0o600,
        flag: 'wx',
      });
      return id;
    },
    take(id) {
      const file = path(id);
      const stat = io.lstatSync(file);
      assert.ok(
        stat.isFile() &&
          stat.nlink === 1 &&
          stat.uid === process.getuid() &&
          (stat.mode & 0o077) === 0,
        'Unsafe validation evidence',
      );
      const raw = io.readFileSync(file, 'utf8');
      // Only one reader can successfully remove this reference.
      io.unlinkSync(file);
      const data = JSON.parse(raw);
      const age = now() - data.created;
      assert.ok(
        age >= 0 && age < 15 * 60 * 1000,
        'Expired validation. Validate again.',
      );
      return data;
    },
    discard,
  };
}

export function committed(git, expected, head) {
  assert.match(head, /^[a-f0-9]{40}$/u);
  assert.equal(
    git(['rev-parse', '--show-toplevel']),
    expected.root,
    'Wrong checkout',
  );
  assert.equal(git(['symbolic-ref', 'HEAD']), expected.ref, 'Branch changed');
  assert.equal(
    git(['remote', 'get-url', '--push', '--all', 'origin']),
    expected.destination,
    'Destination changed',
  );
  assert.equal(git(['rev-parse', 'HEAD']), head, 'Unexpected delivery head');
  assert.equal(
    git(['rev-parse', head + '^{tree}']),
    expected.tree,
    'Committed tree differs from validated content',
  );
  assert.equal(
    git(['status', '--porcelain', '--untracked-files=all']),
    '',
    'Checkout changed since validation',
  );
}
