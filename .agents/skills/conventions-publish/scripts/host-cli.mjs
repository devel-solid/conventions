import assert from 'node:assert/strict';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { PACKAGE_NAME } from '../../../../src/product.mjs';
import { components } from './release.mjs';

function activeCommand(host) {
  for (const directory of host.path.split(delimiter)) {
    const file = host.executable(resolve(directory, 'conventions'));
    if (file) return file;
  }
  return null;
}

export function inspectHost(host, executable = activeCommand(host)) {
  const directories = host.path.split(delimiter);
  // A Node version manager can expose a symlink without pnpm's bin on PATH.
  if (executable && !directories.includes(dirname(executable)))
    directories.push(dirname(executable));
  const pnpmPath = directories.join(delimiter);
  const bin = host.pnpm(['bin', '--global'], pnpmPath);
  assert.ok(isAbsolute(bin), 'Missing pnpm global bin directory');
  const launcher = host.executable(join(bin, 'conventions'));
  assert.ok(
    !executable || executable === launcher,
    'Another conventions executable takes precedence at ' + executable,
  );
  const packages = JSON.parse(
    host.pnpm(
      ['list', '--global', '--depth', '0', '--json', PACKAGE_NAME],
      pnpmPath,
    ),
  );
  const installed = packages[0]?.dependencies?.[PACKAGE_NAME]?.version;
  assert.ok(!launcher || installed, 'Unrecognized global conventions launcher');
  return { executable, pnpmPath, installed };
}

function newer(version, target) {
  const parts = components(version);
  const i = parts.findIndex((part, index) => part !== target[index]);
  return i >= 0 && parts[i] > target[i];
}

export function updateHost(version, host) {
  const result = { target: version, executable: null, observed: null };
  function inspect() {
    result.observed = null;
    result.executable = activeCommand(host);
    const current = inspectHost(host, result.executable);
    if (result.executable) {
      const observed = host.version();
      components(observed);
      result.observed = observed;
    }
    return current;
  }

  try {
    const target = components(version);
    const { installed, pnpmPath } = inspect();
    if (result.observed && newer(result.observed, target))
      return { ...result, status: 'superseded' };
    assert.ok(
      !installed || !newer(installed, target),
      'A newer global package is installed',
    );
    if (result.observed === version && installed === version)
      return { ...result, status: 'current' };

    host.pnpm(
      [
        'add',
        '--global',
        PACKAGE_NAME + '@' + version,
        '--registry',
        'https://registry.npmjs.org/',
      ],
      pnpmPath,
    );
    const after = inspect();
    assert.ok(
      result.executable,
      'conventions is missing from PATH after installation',
    );
    assert.ok(
      after.installed === version && result.observed === version,
      'Global package or active CLI differs from the verified release',
    );
    return { ...result, status: 'updated' };
  } catch (error) {
    return {
      ...result,
      status: 'failed',
      reason:
        error instanceof SyntaxError
          ? 'Invalid pnpm package list'
          : error.message,
    };
  }
}
