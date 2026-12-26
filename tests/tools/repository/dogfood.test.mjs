import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../fixture.mjs';

test('dogfood runs the built installer once and stops if the build fails', (t) => {
  const { root, run, write } = fixture(t);
  write(
    'src/utils/candidate.mjs',
    'export function validate(){return {root:process.cwd(), candidate:{}}}',
  );
  write(
    'src/utils/assembly.mjs',
    `
    export async function distribution(){ if (process.env.FAIL) throw new Error('Build failed'); }
    export function writeDistribution(){console.log('built');}
  `,
  );
  const install = process.execPath + ' dist/cli.js install --repo-root ' + root;
  const refresh = (env) =>
    run('tools', ['repository', 'dogfood'], {
      commands: { [install]: 0 },
      env,
    });
  const ok = refresh();
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(ok.stdout.trim().split('\n'), ['built', install]);
  const failed = refresh({ FAIL: 'yes' });
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /Build failed/);
  assert.equal(failed.stdout, '');
});
