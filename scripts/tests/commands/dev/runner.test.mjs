import assert from 'node:assert/strict';
import {
  linkSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  mkdirSync,
} from 'node:fs';
import { test } from 'node:test';
import { fixture } from '../../fixture.mjs';

test('silent dispatch preserves arguments, input, environment, async output and status', (t) => {
  const { run, write } = fixture(t);
  write(
    'scripts/commands/dev/check.mjs',
    `
    import {readFileSync} from 'node:fs';
    await new Promise(resolve=>setTimeout(resolve,5));
    console.log(JSON.stringify([...process.argv.slice(2),process.env.MESSAGE,readFileSync(0,'utf8')]));
    console.error('diagnostic');
    process.exitCode=7;
  `,
  );
  const args = ['two words', '', '--flag', '*'];
  const result = run('dev:check', args, {
    silent: true,
    env: { MESSAGE: 'café' },
    input: 'in\n',
  });
  assert.equal(result.status, 7, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [...args, 'café', 'in\n']);
  assert.match(result.stderr, /diagnostic/);
});

test('only a registered event can load an unlinked regular file', (t) => {
  const { run, write, root } = fixture(t);
  const mock = write(
    'event.mjs',
    `delete process.env.npm_lifecycle_event;
    if(process.env.EVENT)process.env.npm_lifecycle_event=process.env.EVENT;`,
  );
  const reject = (event, reason) => {
    const result = run('dev:check', [], { mock, env: { EVENT: event } });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, reason);
    assert.equal(result.stdout, '');
  };
  const code = "console.log('unexpected')";
  const outside = write('outside.mjs', code);
  write('scripts/commands/dev/unknown.mjs', code);
  for (const event of [
    '',
    '../outside',
    'dev:check:extra',
    'dev:unknown',
    'prepack',
    'A:1',
  ])
    reject(event, /registered/);
  const dir = root + '/scripts/commands/dev',
    path = dir + '/check.mjs';
  write('scripts/commands/dev/check.mjs', code);
  unlinkSync(path);
  reject('dev:check', /ENOENT/);
  for (const link of [symlinkSync, linkSync]) {
    link(outside, path);
    reject('dev:check', /Unsafe/);
    unlinkSync(path);
  }
  mkdirSync(path);
  reject('dev:check', /Unsafe/);
  renameSync(dir, root + '/elsewhere');
  symlinkSync(root + '/elsewhere', dir);
  reject('dev:check', /Unsafe command directory/);
});
