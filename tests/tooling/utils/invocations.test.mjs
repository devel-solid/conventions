import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkInvocation,
  checkBootstrap,
} from '../../../tooling/utils/invocations.mjs';

test('facade selectors are checked in workflows and publisher examples', () => {
  for (const selectors of [
    '--help',
    'publish --help',
    'repository format --help',
    'ci prepare',
    'publish prepare "$BASE" "$VERSION"',
    'ci verify',
    'publish verify "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"',
    'publish check-merge "$PR" "$BASE_SHA" "$HEAD_SHA" "$VERSION"',
  ]) {
    checkInvocation('pnpm tools ' + selectors, 'workflow');
    checkInvocation('pnpm run tools ' + selectors, 'action');
    checkInvocation('pnpm --silent tools ' + selectors, 'publisher');
    checkInvocation('pnpm --silent run tools ' + selectors, 'publisher');
  }
  checkInvocation('pnpm version "$VERSION" --no-git-tag-version', 'publisher');
  checkInvocation('./install --ci', 'action');
  checkInvocation(
    "PNPM_VERSION=$(jq -er '.engines.pnpm | select(.)' package.json)",
    'action',
  );
});

test('retired scripts, binaries, filters and direct module paths fail', () => {
  for (const command of [
    'pnpm run check',
    'pnpm build',
    'pnpm tooling ci plan',
    'pnpm run tooling ci plan',
    'pnpm --silent tooling ci plan',
    'pnpm --silent run tooling ci plan',
    'pnpm exec tooling ci plan',
    'pnpm exec tools ci plan',
    'pnpm --filter app run tools ci plan',
    'pnpm -r run check',
    'tooling ci plan',
    'tools ci plan',
    'exec tools ci plan',
    'tools; pnpm tools ci plan',
    'node ./tooling/index.mjs ci plan',
    'node tooling/ci/plan.mjs',
    './tooling/repository/check.mjs',
    'node packages/tooling/src/cli.mjs',
  ])
    assert.throws(
      () => checkInvocation(command, 'hook'),
      /hook must use pnpm tools/,
    );
});

test('invalid selectors identify the source and rejected pair', () => {
  for (const command of [
    'tools',
    'tools ci',
    'tools --help extra',
    'tools dev --help',
    'tools ci check-merge',
    'tools publish chek-merge',
    'tools repository chek',
    'tools ci $OPERATION',
    'tools $GROUP prepare',
    'tools repository prepare',
    'tools constructor toString',
  ]) {
    for (const prefix of ['pnpm ', 'pnpm --silent run '])
      assert.throws(() => checkInvocation(prefix + command, 'source'), {
        message: 'source calls invalid command ' + command,
      });
  }
});

test('selectors cannot cross shell command boundaries or hide a later typo', () => {
  const verify = (text) => checkInvocation(text, 'workflow');
  verify('pnpm tools ci verify\npnpm tools ci plan');
  verify('pnpm tools ci verify "$(pnpm tools ci plan)"');
  assert.throws(
    () => verify('pnpm tools ci verify "$(pnpm tools ci plna)"'),
    /invalid command tools ci plna/,
  );
  for (const separator of [';', '&&', '||', '|', '\n']) {
    assert.throws(
      () => verify('pnpm tools ci' + separator + 'plan'),
      /invalid command tools ci/,
    );
    assert.throws(
      () => verify('pnpm tools ci plan' + separator + 'pnpm tools ci plna'),
      /invalid command tools ci plna/,
    );
  }
});

test('installer and hook argument arrays must use the same literal facade selectors', () => {
  for (const file of ['install', '.githooks/pre-push']) {
    checkBootstrap(
      "#!/usr/bin/env node\nrun('pnpm',['ci',...flags]); run('pnpm',['tools','repository','check']);",
      file,
    );
    checkBootstrap(
      "execFileSync('pnpm',['--silent','run','tools','ci','plan',arg]);",
      file,
    );
    checkBootstrap('run(`pnpm`, [`tools`, `ci`, `plan`]);', file);
    checkBootstrap("run('pnpm',['run','tools','ci','plan'])", file);
    checkBootstrap("run('pnpm',['--silent','tools','ci','plan'])", file);
    for (const call of [
      "run('pnpm',['tooling','ci','plan'])",
      "run('pnpm',['run','tooling','ci','plan'])",
      "run('pnpm',['exec','tools','ci','plan'])",
      "run('tooling',['repository','check'])",
      "run('pnpm',['tools','repository','prepare'])",
      'run(`pnpm`, [`tools`, `repository`, `prepare`])',
      "execSync('pnpm tools repository prepare')",
      'execSync(`pnpm tools ci ${operation}`)',
      "run('pnpm',['tools','ci',operation])",
      "run('pnpm',['run','check'])",
      "run('tools',['repository','check'])",
      "spawnSync('pnpm',args)",
      "spawnSync(process.execPath,['tooling/ci/plan.mjs'])",
      'import(`./tooling/ci/plan.mjs`)',
      "import './tooling/repository/check.mjs'",
    ])
      assert.throws(
        () => checkBootstrap(call, file),
        (error) => error.message.includes(file + ':1'),
      );
  }
});
