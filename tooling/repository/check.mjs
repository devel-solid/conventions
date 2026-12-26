import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { parsers } from 'prettier/plugins/markdown';
import { assembleResources } from '../../src/utils/assembly.mjs';
import { validate } from '../../src/utils/candidate.mjs';
import { checkResources } from '../../src/utils/check-resources.mjs';
import { getProductSkills } from '../../src/utils/support.mjs';
import { checkManifest } from '../utils/manifests.mjs';
import { livePackage } from '../utils/release.mjs';
import { checkModules, checkSkillTests } from '../utils/modules.mjs';
import { checkInvocation, checkBootstrap } from '../utils/invocations.mjs';
import { run as format } from './format.mjs';
import { run as test } from './test.mjs';

const read = (path) => readFileSync(path, 'utf8');

function filesIn(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name));
}

async function checkCallers() {
  for (const file of ['install', ...filesIn('.githooks')])
    checkBootstrap(read(file), file);
  for (const file of filesIn('.github').filter((file) =>
    /\/(?:workflows\/[^/]+|action)\.ya?ml$/u.test(file),
  )) {
    const config = parse(read(file));
    for (const job of Object.values(config.jobs ?? { action: config.runs })) {
      for (const step of job.steps ?? [])
        if (step.run) checkInvocation(step.run, file);
    }
  }
  const publisher = '.agents/skills/conventions-publish/SKILL.md';
  function checkExamples(node) {
    if (
      node.type === 'inlineCode' ||
      (node.type === 'code' && ['sh', 'bash'].includes(node.lang))
    )
      checkInvocation(node.value, publisher);
    for (const child of node.children ?? []) checkExamples(child);
  }
  checkExamples(await parsers.markdown.parse(read(publisher)));
}

export async function run() {
  const pkg = livePackage();
  checkManifest(pkg, parse(read('pnpm-lock.yaml')));
  const files = new Set(['src', 'tooling', 'tests'].flatMap(filesIn));
  checkSkillTests(files, getProductSkills());
  checkModules(pkg, files, read);
  // The source parser also accepts syntax outside Node's ESM grammar.
  for (const file of files)
    if (/^(?:src|tooling)\/utils\/.*\.mjs$/u.test(file))
      execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  await checkCallers();
  await format({ check: true });
  await test();
  const { candidate } = validate('.');
  const resources = await assembleResources(candidate);
  process.exitCode = checkResources(process.cwd(), resources);
}
