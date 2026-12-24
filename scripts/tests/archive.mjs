import { artifactName } from '../helpers/ci.mjs';
import { DISTRIBUTED_SUPPORT } from '../../src/cli/helpers/product.mjs';
import { gzipSync } from 'node:zlib';
export function tar(entries) {
  const parts = [];
  for (const { name, body = '', type = '0', mode = 0o644 } of entries) {
    const payload = Buffer.from(body),
      header = Buffer.alloc(512);
    header.write(name, 0, 100);
    header.write(mode.toString(8).padStart(7, '0') + '\0', 100, 8);
    header.write(payload.length.toString(8).padStart(11, '0') + '\0', 124, 12);
    header.fill(32, 148, 156);
    header[156] = type.charCodeAt(0);
    const sum = header.reduce((a, b) => a + b, 0);
    header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
    parts.push(
      header,
      payload,
      Buffer.alloc((512 - (payload.length % 512)) % 512),
    );
  }
  return gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]));
}

export function completeArchive() {
  const pkg = {
    name: '@devel-solid/conventions',
    version: '0.4.0',
    type: 'module',
    imports: {
      '#engine': './dist/assets/skills/conventions-build/scripts/lib/index.mjs',
    },
    license: 'MIT',
    bin: { conventions: 'dist/cli.js' },
    files: ['dist'],
    os: ['linux', 'darwin'],
    engines: { node: '^22.0.0' },
  };
  const entries = [
    { name: 'package/package.json', body: JSON.stringify(pkg) },
    { name: 'package/README.md', body: '# conventions' },
    { name: 'package/LICENSE', body: 'MIT' },
    { name: 'package/dist/cli.js', body: '#!/usr/bin/env node\n', mode: 0o755 },
    {
      name: 'package/dist/assets/conventions/conventions-cli.md',
      body: '---\ndefaultConvention: conventions-cli\ntrigger: [Read before updating skills.]\n---\n# Conventions CLI\n\nRun conventions install.\n',
    },
    {
      name: 'package/dist/assets/conventions/conventions-usage.md',
      body: '---\ndefaultConvention: conventions-usage\ntrigger: [Read before editing rules.]\n---\n# Conventions usage\n\nUse conventions-write.\n',
    },
  ];
  for (const [id, paths] of Object.entries(DISTRIBUTED_SUPPORT)) {
    entries.push({
      name: `package/dist/assets/skills/${id}/SKILL.md`,
      body: `---\nname: ${id}\ndescription: Perform the operation.\nlicense: MIT\nmetadata:\n  generatedBy: "${pkg.name}"\n  generatorVersion: ${pkg.version}\n---\n# Operation\n`,
    });
    for (const path of paths)
      entries.push({
        name: `package/dist/assets/skills/${id}/${path}`,
        body: 'Test support.\n',
      });
  }
  return { pkg, entries };
}

export const page = (key, items) => ({
  [key]: items,
  total_count: items.length,
});
export function validation(pr, candidate, digest) {
  const success = { status: 'completed', conclusion: 'success' };
  const { sha: head, repo } = pr.head;
  const api = 'gh api repos/' + repo.full_name + '/actions/';
  const run = {
    ...success,
    id: 42,
    display_title: `Validate PR ${pr.number}`,
    pull_requests: [pr],
    path: '.github/workflows/node.yml',
    event: 'pull_request',
    head_sha: head,
    repository: repo,
    head_repository: repo,
    run_number: 7,
    run_attempt: candidate.attempt,
  };
  const job = {
    ...success,
    id: 3,
    name: 'Conventions PR validation',
    completed_at: '2026-11-20',
  };
  const artifact = {
    id: 99,
    expired: false,
    created_at: job.completed_at,
    digest,
    workflow_run: { id: 42, head_sha: head },
    name: artifactName(candidate),
  };

  function responses({
    runs = [run],
    jobs = [job],
    artifacts = [artifact],
  } = {}) {
    const workflow = api + 'workflows/node.yml/runs?event=pull_request';
    const path = api + 'runs/' + run.id;
    return {
      [`${workflow}&head_sha=${head}&per_page=100`]: page(
        'workflow_runs',
        runs,
      ),
      [`${path}/attempts/${candidate.attempt}/jobs`]: page('jobs', jobs),
      [path + '/artifacts?per_page=100']: page('artifacts', artifacts),
    };
  }
  return { job, run, artifact, responses };
}
