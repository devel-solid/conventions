import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from 'yaml';
import { parsers } from 'prettier/plugins/markdown';
import { checkManifest, checkRootCli } from '../../utils/manifests.mjs';
import { checkModules } from '../../utils/modules.mjs';
import { checkInvocation } from '../../utils/invocations.mjs';

const read = (path) => readFileSync(path, 'utf8');
const manifest = (path) => parse(read(join(path, 'package.json')));

function filesIn(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name));
}

export async function run() {
  const { requiredScripts } = parse(read('pnpm-workspace.yaml'));
  const root = manifest('.');
  const projects = JSON.parse(
    execFileSync('pnpm', ['-r', 'list', '--depth', '-1', '--json'], {
      encoding: 'utf8',
    }),
  );
  const workspace = new Map(
    projects.map(({ name, path }) => [name, manifest(path)]),
  );
  assert(
    root.private && workspace.has(root.name),
    'Expected the private workspace root',
  );
  checkManifest(root, [], workspace);
  checkRootCli(root, workspace);
  assert(
    !readdirSync('.').includes('tests'),
    'Place tests in the owning package',
  );
  for (const [name, command] of Object.entries(root.scripts)) {
    checkInvocation(command, 'root script ' + name, root, workspace, {
      rootScript: true,
    });
  }

  const sources = [];
  for (const { name, path } of projects) {
    if (name === root.name) continue;
    const pkg = workspace.get(name);
    checkManifest(pkg, requiredScripts, workspace);
    const files = new Set(
      ['src', 'tests']
        .flatMap((dir) => filesIn(join(path, dir)))
        .map((file) => relative(path, file)),
    );
    assert(
      [...files].some(
        (file) => file.startsWith('tests/') && file.endsWith('.test.mjs'),
      ),
      name + ' has no tests',
    );
    sources.push({ pkg, files, read: (file) => read(join(path, file)) });
  }
  checkModules(sources, workspace);

  const check = (text, file) => checkInvocation(text, file, root, workspace);
  for (const file of filesIn('.githooks')) check(read(file), file);
  for (const file of filesIn('.github').filter((file) =>
    /\/(?:workflows\/[^/]+|action)\.ya?ml$/u.test(file),
  )) {
    const config = parse(read(file));
    for (const job of Object.values(config.jobs ?? { action: config.runs })) {
      for (const step of job.steps ?? []) if (step.run) check(step.run, file);
    }
  }
  const publisher = '.agents/skills/conventions-publish/SKILL.md';
  function checkExamples(node) {
    if (
      node.type === 'inlineCode' ||
      (node.type === 'code' && ['sh', 'bash'].includes(node.lang))
    )
      check(node.value, publisher);
    for (const child of node.children ?? []) checkExamples(child);
  }
  checkExamples(await parsers.markdown.parse(read(publisher)));
}
