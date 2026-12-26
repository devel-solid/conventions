import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { artifactName, integrityOf } from '../../../tooling/utils/ci.mjs';
import {
  workflow,
  version as release,
  name,
  base,
  tree,
  digest,
} from './workflow.mjs';

test('inspection packs without lifecycle scripts and binds outputs to checked bytes', (t) => {
  const { invoke, write, root, pr } = workflow(t);
  const bytes = Buffer.from('inspected tarball'),
    checksum = integrityOf(bytes);
  const temp = join(root, 'runner temp');
  const filename = join(temp, 'devel-solid-conventions-' + release + '.tgz');
  const packed = { name, filename, version: release, integrity: checksum };
  const pack = (
    data,
    failure,
    inspection = { ok: true, candidate: packed },
  ) => {
    write(filename.slice(root.length + 1), bytes);
    return invoke(
      'inspect',
      {
        release,
        env: { RUNNER_TEMP: temp },
        event: { pull_request: pr },
        data: {
          ['pnpm pack --ignore-scripts --json --out ' + filename]: data,
          ['pnpm --silent tools repository inspect ' + filename]: inspection,
        },
      },
      failure,
    );
  };
  const file = join(
    temp,
    artifactName({
      version: release,
      base,
      tree,
      integrity: checksum,
      attempt: 1,
    }),
  );
  const { calls, output } = pack(packed);
  assert.deepEqual(
    calls.filter(([program]) => program === 'pnpm'),
    [
      ['pnpm', 'pack', '--ignore-scripts', '--json', '--out', filename],
      ['pnpm', '--silent', 'tools', 'repository', 'inspect', filename],
    ],
  );
  assert.equal(output, `archive=${file}\ndigest=${digest(bytes)}`);
  assert.deepEqual(readFileSync(file), bytes);
  pack(packed, true, { ok: false, candidate: packed });
  pack(packed, true, {
    ok: true,
    candidate: { ...packed, integrity: integrityOf('modified') },
  });
  for (const key of Object.keys(packed))
    pack({ ...packed, [key]: 'other' }, true);
});
