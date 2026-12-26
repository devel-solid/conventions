import { readArgs } from '../utils/arguments.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { parsers } from 'prettier/plugins/markdown';
import { assembleResources } from '../../src/utils/assembly.mjs';
import { validate } from '../../src/utils/candidate.mjs';
import { checkResources } from '../utils/check-resources.mjs';
import { checkNode } from '../utils/checkout.mjs';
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

async function checkSyntax(files) {
  // The source parser also accepts syntax outside Node's ESM grammar.
  const pending = files
    .values()
    .filter((file) => /^(?:src\/utils|scripts)\/.*\.mjs$/u.test(file));
  async function worker() {
    for (const file of pending) {
      const child = spawn(process.execPath, ['--check', file], {
        stdio: 'inherit',
      });
      const [status, signal] = await once(child, 'close');
      if (status !== 0)
        throw Object.assign(
          new Error(`Syntax check failed for ${file} (${signal ?? status})`),
          { status },
        );
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(4, availableParallelism()) }, worker),
  );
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
checkNode();
const pkg = livePackage();
const files = new Set([
  'install',
  ...['.githooks', 'src', 'scripts', 'tests'].flatMap(filesIn),
]);
checkManifest(pkg, parse(read('pnpm-lock.yaml')), files);
checkSkillTests(files, getProductSkills());
checkModules(pkg, files, read);
try {
  await checkSyntax(files);
  await checkCallers(pkg.scripts);
  run('pnpm', ['dev:check-format']);
  run('pnpm', ['dev:test']);
  const { candidate } = validate('.');
  const resources = await assembleResources(candidate);
  process.exitCode = checkResources(process.cwd(), resources);
} catch (error) {
  reportFailure(error);
}
