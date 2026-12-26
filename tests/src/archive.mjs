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
    license: 'MIT',
    bin: { conventions: 'dist/cli.js' },
    publishConfig: { access: 'public' },
    scripts: { 'dev:build': 'node scripts/dev/build.mjs' },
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
      body: '---\ndefaultConvention: conventions-cli\ntrigger: [Read before updating skills.]\n---\n# Conventions CLI\n\nRun pnpm exec conventions install.\n',
    },
    {
      name: 'package/dist/assets/conventions/conventions-usage.md',
      body: '---\ndefaultConvention: conventions-usage\ntrigger: [Read before editing rules.]\n---\n# Conventions usage\n\nUse conventions-write.\n',
    },
  ];
  for (const [id, paths] of Object.entries({
    'conventions-optimize': [
      'scripts/review-conventions.mjs',
      'references/refactoring-examples.md',
    ],
    'conventions-write': ['references/writing-examples.md'],
  })) {
    entries.push({
      name: `package/dist/assets/skills/${id}/SKILL.md`,
      body: `---\nname: ${id}\ndescription: Perform the operation.\nlicense: MIT\nmetadata:\n  generatedBy: "${pkg.name}"\n  generatorVersion: ${pkg.version}\n---\n# Operation\n`,
    });
    for (const path of [
      'scripts/validate.mjs',
      'scripts/sync.mjs',
      'scripts/lib/index.mjs',
      'scripts/THIRD-PARTY-NOTICES.txt',
      ...paths,
    ])
      entries.push({
        name: `package/dist/assets/skills/${id}/${path}`,
        body: 'Test support.\n',
      });
  }
  const source = {
    ...pkg,
    bin: { conventions: 'src/cli.mjs' },
    engines: { ...pkg.engines, pnpm: '12.23.0' },
    publishConfig: { access: 'public', bin: pkg.bin, engines: pkg.engines },
  };
  return { pkg: source, entries };
}
