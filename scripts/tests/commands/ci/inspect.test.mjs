import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { completeArchive, tar } from '../../archive.mjs';
import { artifactName, integrityOf } from '../../../helpers/ci.mjs';
import { workflow, pkg, name, pr, base, tree, digest } from './workflow.mjs';

test('inspection packs without lifecycle scripts and binds outputs to checked bytes', (t) => {
  const { invoke, write, root } = workflow(t, true);
  const { pkg: source, entries } = completeArchive();
  const release = source.version;
  const manifest = { ...source, scripts: { ...pkg.scripts } };
  delete manifest.scripts.prepack;
  for (const entry of entries) {
    if (entry.name === 'package/package.json')
      entry.body = JSON.stringify(manifest);
    else write(entry.name.slice(8), entry.body, entry.mode);
  }
  const bytes = tar(entries),
    checksum = integrityOf(bytes);
  const filename = join(root, 'devel-solid-conventions-' + release + '.tgz');
  const packed = { name, filename, version: release, integrity: checksum };
  const pack = (data, failure) => {
    write(filename.slice(root.length + 1), bytes);
    return invoke(
      'inspect',
      {
        release,
        manifest: source,
        event: { pull_request: pr },
        data: { ['pnpm pack --ignore-scripts --json --out ' + filename]: data },
      },
      failure,
    );
  };
  const file = join(
    root,
    artifactName({
      version: release,
      base,
      tree,
      integrity: checksum,
      attempt: 1,
    }),
  );
  assert.equal(pack(packed).output, `archive=${file}\ndigest=${digest(bytes)}`);
  assert.deepEqual(readFileSync(file), bytes);
  for (const key of Object.keys(packed))
    pack({ ...packed, [key]: 'other' }, true);
});
