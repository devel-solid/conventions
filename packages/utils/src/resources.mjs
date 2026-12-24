import { validateResourceLinks } from './links.mjs';
import { EngineError, relativePath, uniquePaths } from './paths.mjs';
import { decode, exactKeys, frontmatter } from './markdown.mjs';
export function validPackageVersion(value) {
  if (typeof value !== 'string') return false;
  const match =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/u.exec(
      value,
    );
  return (
    !!match &&
    (!match[4] ||
      match[4]
        .split('.')
        .every((v) => !/^\d+$/u.test(v) || v === '0' || !v.startsWith('0')))
  );
}
const fail = (code, message, path) => {
  throw new EngineError(code, message, 2, path);
};
export function validateSkill(files, path) {
  if (!files['SKILL.md']) fail('SKILL_ENTRY', 'Missing SKILL.md.', path);
  const header = frontmatter(
    decode(files['SKILL.md'], `${path}/SKILL.md`),
    `${path}/SKILL.md`,
  );
  if (!header)
    fail(
      'SKILL_FRONTMATTER',
      'SKILL.md requires standard YAML frontmatter.',
      path,
    );
  const f = header.fields;
  if (
    typeof f.name !== 'string' ||
    typeof f.description !== 'string' ||
    !f.name.trim() ||
    !f.description.trim()
  )
    fail(
      'SKILL_FRONTMATTER',
      'Skill name and description must be nonempty strings.',
      path,
    );
  relativePath(f.name);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(f.name) || f.name.length > 64)
    fail('RESOURCE_ID', 'Invalid skill ID: ' + f.name + '.', path);

  if (
    f.metadata !== undefined &&
    (!f.metadata ||
      typeof f.metadata !== 'object' ||
      Array.isArray(f.metadata) ||
      Object.values(f.metadata).some((v) => typeof v !== 'string'))
  )
    fail(
      'SKILL_METADATA',
      'Standard skill metadata values must be strings.',
      path,
    );
  exactKeys(
    f,
    ['name', 'description'],
    ['license', 'compatibility', 'metadata', 'allowed-tools'],
    path,
  );
  for (const key of ['license', 'compatibility', 'allowed-tools'])
    if (f[key] !== undefined && typeof f[key] !== 'string')
      fail('SKILL_FRONTMATTER', `${key} must be a string.`, path);
  if (
    f.compatibility !== undefined &&
    (!f.compatibility.trim() || [...f.compatibility].length > 500)
  )
    fail(
      'SKILL_FRONTMATTER',
      'compatibility must be nonblank and at most 500 characters.',
      path,
    );
  return { name: f.name, header };
}

export function validateSkills(skills) {
  const skillRoots = skills.map((s) => s.path);
  return skills.map((s) => {
    uniquePaths(Object.keys(s.files));
    const parsed = validateSkill(s.files, s.path);
    if (parsed.name !== s.id)
      throw new EngineError(
        'SKILL_ID',
        `Skill name ${parsed.name} does not match directory ${s.id}.`,
        2,
        s.path,
      );
    for (const [relative, content] of Object.entries(s.files))
      if (/\.(?:md|mdx)$/iu.test(relative)) {
        const text =
          relative === 'SKILL.md'
            ? parsed.header.body
            : decode(content, `${s.path}/${relative}`);
        validateResourceLinks(text, `${s.path}/${relative}`, {
          kind: 'skill',
          ownRoot: s.path,
          ownFiles: s.files,
          skillRoots,
        });
      }
    return { path: s.path, ...parsed.header };
  });
}
