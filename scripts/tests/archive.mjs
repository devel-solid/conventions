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
  ];
  for (const id of [
    'conventions-write',
    'conventions-build',
    'conventions-optimize',
  ]) {
    entries.push({
      name: `package/dist/assets/skills/${id}/SKILL.md`,
      body: `---\nname: ${id}\ndescription: Perform the operation.\nlicense: MIT\nmetadata:\n  generatedBy: "${pkg.name}"\n  generatorVersion: ${pkg.version}\n---\n# Operation\n`,
    });
  }
  for (const path of [
    'conventions-build/scripts/THIRD-PARTY-NOTICES.txt',
    'conventions-write/references/writing-examples.md',
    'conventions-build/scripts/build-agents.mjs',
    'conventions-build/scripts/lib/index.mjs',
    'conventions-optimize/references/refactoring-examples.md',
    'conventions-optimize/scripts/review-conventions.mjs',
  ])
    entries.push({
      name: `package/dist/assets/skills/${path}`,
      body: path.endsWith('.md')
        ? '# Writing examples\n'
        : 'export const valid = true;\n',
    });
  return { pkg, entries };
}
