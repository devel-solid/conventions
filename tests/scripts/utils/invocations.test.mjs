import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkInvocation } from '../../../scripts/utils/invocations.mjs';

import { checkModules } from '../../../scripts/utils/modules.mjs';

const scripts = {
  'ci:plan': 'node scripts/ci/plan.mjs',
  'dev:check': 'node scripts/dev/check.mjs',
};
const shell = (text) => checkInvocation(text, 'workflow', scripts);

test('shell callers use literal manifest entries or pnpm built-ins', () => {
  for (const prefix of ['', 'run ', '--silent ', '--silent run '])
    shell('pnpm ' + prefix + 'ci:plan "$VALUE"');
  for (const command of [
    'ci',
    'version',
    '--version',
    'view',
    'pack',
    'publish',
  ])
    shell('pnpm ' + command);
  shell('pnpm run');
  shell("sh -c 'pnpm ci:plan'");
  shell('pnpm run "dev:check"');
  shell('# pnpm ci:unknown');

  shell('node src/skills/example/scripts/dev/check.mjs');
  shell('node --test tests/scripts/ci/inspect.test.mjs');
  shell('./install --ci');
  shell('node .agents/skills/example/scripts/validate.mjs');
  shell('pnpm dev:check "$(pnpm ci:plan)"');
  for (const command of [
    'pnpm run pack',
    "bash -c 'pnpm ci:missing'",
    'pnpm ci:unknown',
    'pnpm run dev:check:all',
    'pnpm $NAME',
    'pnpm run ci:$OP',
    'pnpm run constructor',
    'pnpm exec ci:plan',
    'pnpm --filter app run dev:check',
    'node ./scripts/dev/check.mjs',
    'node scripts/utils/../dev/check.mjs',
    'pnpm run \\' + '\n ci:missing',
    'echo \x60pnpm ci:missing\x60',
    './scripts/ci/plan.mjs',
    'exec ci:plan',
    'echo "$(pnpm ci:plna)"',
  ])
    assert.throws(() => shell(command), /workflow/);
  for (const separator of [';', '&&', '||', '|', '\n'])
    assert.throws(
      () => shell('pnpm ci:plan' + separator + 'pnpm ci:plna'),
      /workflow calls invalid command ci:plna/,
    );
});

test('programs and bootstrap files use the same manifest for subprocess calls', () => {
  for (const file of [
    'install',
    '.githooks/pre-push',
    'scripts/release/prepare.mjs',
    'tests/scripts/fixture.mjs',
  ]) {
    const check = (text) =>
      checkModules({ name: 'test', scripts }, new Set([file]), () => text);
    check("run('pnpm',['ci',...flags]);run('pnpm',['dev:check']);");
    check("execFileSync('pnpm',['--silent','run','ci:plan',arg]);");
    check("io.pnpm(['ci:plan'],{progress:true})");
    if (!file.startsWith('tests/'))
      assert.throws(
        () =>
          check(
            "const path = 'scripts/ci/plan.mjs'; spawnSync(process.execPath,[path])",
          ),
        /must use pnpm/,
      );
    check(
      "spawnSync(process.execPath,['src/skills/example/scripts/validate.mjs'])",
    );
    for (const call of [
      "run('pnpm',['run','check'])",
      "spawnSync('dev:check',[])",
      "run('dev:missing',[])",
      "execFileSync('/usr/bin/pnpm',['dev:unknown'])",
      'io?.pnpm([name])',
      "io['pnpm'](['ci:unknown'])",
      "io.pnpm(['ci:plan:now'])",
      'io.pnpm([name])',
      "spawnSync('pnpm',args)",
      "run('pnpm',['ci:' + name])",
      "execSync('pnpm ci:unknown')",
      "execFileSync('sh',['-c','echo $(pnpm ci:unknown)'])",
      'execSync(`pnpm ci:${operation}`)',
      "spawnSync(process.execPath,['scripts/ci/plan.mjs'])",
      "run('node',['./scripts/dev/check.mjs'])",
    ])
      assert.throws(
        () => check(call),
        (error) => error.message.includes(file + ':1'),
      );
  }
});
