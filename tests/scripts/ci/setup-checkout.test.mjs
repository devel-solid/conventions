// Resource test: standalone pnpm setup in the composite action
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, symlinkSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { fixture, getWorkspace } from '../fixture.mjs';

test('pnpm setup verifies the downloaded bytes before extraction and PATH changes', (t) => {
  const action = parse(
    readFileSync(
      getWorkspace() + '/.github/actions/setup-checkout/action.yml',
      'utf8',
    ),
  );
  const install = action.runs.steps.find((step) => step.env?.PNPM_SHA256);
  assert.equal(install.shell, 'bash');
  assert.match(install.env.PNPM_SHA256, /^[0-9a-f]{64}$/u);
  assert.doesNotMatch(install.run, /get\.pnpm\.io/u);

  const { root, write } = fixture(t, { installed: false });
  const version = JSON.parse(readFileSync(root + '/package.json', 'utf8'))
    .engines.pnpm;
  // Restrict PATH to the tools needed by this step. No network or installation.
  const bin = root + '/tools';
  function tool(name, body) {
    write(
      'tools/' + name,
      "#!/usr/bin/env node\nimport fs from 'node:fs';\n" + body,
      0o755,
    );
  }
  tool(
    'jq',
    "console.log(JSON.parse(fs.readFileSync(process.argv.at(-1), 'utf8')).engines.pnpm)",
  );
  tool(
    'curl',
    `
    const args = process.argv.slice(2);
    fs.appendFileSync(process.env.TRACE, args.find(arg => arg.startsWith('https://')) + '\\n');
    fs.writeFileSync(args[args.indexOf('--output') + 1], process.env.DOWNLOAD);
  `,
  );
  // Use Node's SHA-256 on both supported hosts, including those without sha256sum.
  tool(
    'sha256sum',
    `
    import { createHash } from 'node:crypto';
    import assert from 'node:assert/strict';
    assert.deepEqual(process.argv.slice(2), ['--check', '-']);
    const [expected, file] = fs.readFileSync(0, 'utf8').trim().split(/\\s+/);
    const actual = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    fs.appendFileSync(process.env.TRACE, 'verify ' + file + '\\n');
    if (actual !== expected) process.exit(1);
  `,
  );
  tool(
    'tar',
    `
    fs.appendFileSync(process.env.TRACE, 'extract ' + process.argv.slice(2).join(' ') + '\\n');
  `,
  );
  symlinkSync(process.execPath, bin + '/node');
  symlinkSync('/usr/bin/mktemp', bin + '/mktemp');
  symlinkSync('/bin/mkdir', bin + '/mkdir');

  const archive = 'fixture archive';
  const url = `https://github.com/pnpm/pnpm/releases/download/v${version}/pnpm-linux-x64.tar.gz`;
  for (const download of [archive + '!', archive]) {
    const env = {
      PATH: bin,
      RUNNER_TEMP: root,
      GITHUB_ENV: write('env', ''),
      GITHUB_PATH: write('path', ''),
      TRACE: write('trace', ''),
      PNPM_SHA256: createHash('sha256').update(archive).digest('hex'),
      DOWNLOAD: download,
    };
    const result = spawnSync(
      '/bin/bash',
      ['--noprofile', '--norc', '-eo', 'pipefail', '-c', install.run],
      {
        cwd: root,
        env,
        encoding: 'utf8',
        timeout: 10000,
      },
    );
    assert.ifError(result.error);
    const valid = download === archive;
    assert.equal(result.status, valid ? 0 : 1, result.stderr);
    const calls = [url, 'verify pnpm.tar.gz'];
    if (valid) calls.push('extract -xzf pnpm.tar.gz -C bin');
    assert.deepEqual(readFileSync(env.TRACE, 'utf8').trim().split('\n'), calls);
    const settings = readFileSync(env.GITHUB_ENV, 'utf8').trim();
    const path = readFileSync(env.GITHUB_PATH, 'utf8').trim();
    if (valid) {
      assert.ok(settings.startsWith('PNPM_HOME=' + root + '/'));
      assert.equal(path, settings.slice('PNPM_HOME='.length) + '/bin');
    } else {
      assert.equal(settings, '');
      assert.equal(path, '');
    }
  }
});
