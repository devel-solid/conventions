import { readArgs } from '../utils/arguments.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { parsers } from 'prettier/plugins/markdown';
import { assembleResources } from '../../src/utils/assembly.mjs';
import { validate } from '../../src/utils/candidate.mjs';
import { checkResources } from '../utils/check-resources.mjs';
import { getProductSkills } from '../../src/utils/support.mjs';
import { checkManifest } from '../utils/manifests.mjs';
import { livePackage } from '../utils/release.mjs';
import { checkModules, checkSkillTests } from '../utils/modules.mjs';
import { checkInvocation } from '../utils/invocations.mjs';
import { run, reportFailure } from '../utils/run.mjs';

const read = (path) => readFileSync(path, 'utf8');

function filesIn(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name));
}

async function checkCallers(scripts) {
  for (const file of filesIn('.github').filter((file) =>
    /\/(?:workflows\/[^/]+|action)\.ya?ml$/u.test(file),
  )) {
    const config = parse(read(file));
    for (const job of Object.values(config.jobs ?? { action: config.runs })) {
      for (const step of job.steps ?? [])
        if (step.run) checkInvocation(step.run, file, scripts);
    }
  }
  const publisher = '.agents/skills/conventions-publish/SKILL.md';
  function checkExamples(node) {
    if (
      node.type === 'inlineCode' ||
      (node.type === 'code' && ['sh', 'bash'].includes(node.lang))
    )
      checkInvocation(node.value, publisher, scripts);
    for (const child of node.children ?? []) checkExamples(child);
  }
  checkExamples(await parsers.markdown.parse(read(publisher)));
}

readArgs();
const pkg = livePackage();
const files = new Set([
  'install',
  ...['.githooks', 'src', 'scripts', 'tests'].flatMap(filesIn),
]);
checkManifest(pkg, parse(read('pnpm-lock.yaml')), files);
checkSkillTests(files, getProductSkills());
checkModules(pkg, files, read);
// The source parser also accepts syntax outside Node's ESM grammar.
for (const file of files)
  if (/^(?:src\/utils|scripts)\/.*\.mjs$/u.test(file))
    execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
await checkCallers(pkg.scripts);
try {
  run('pnpm', ['dev:check-format']);
  run('pnpm', ['dev:test']);
  const { candidate } = validate('.');
  const resources = await assembleResources(candidate);
  process.exitCode = checkResources(process.cwd(), resources);
} catch (error) {
  reportFailure(error);
}
