import { accessSync, constants, realpathSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { PACKAGE_NAME } from '../../src/cli/helpers/product.mjs';
import { components } from './release.mjs';

function executable(file) {
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile() ? realpathSync(file) : null;
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code)) return null;
    throw error;
  }
}

function activeCommand({ path, executable: lookup = executable }) {
  for (const directory of path.split(delimiter)) {
    const file = lookup(resolve(directory, 'conventions'));
    if (file) return file;
  }
  return null;
}

function inspectHost(host, active) {
  const directories = host.path.split(delimiter);
  // A Node version manager can expose a symlink without pnpm's bin on PATH.
  if (active && !directories.includes(dirname(active)))
    directories.push(dirname(active));
  const pnpmPath = directories.join(delimiter);
  const bin = host.pnpm(['bin', '--global'], pnpmPath);
  assert.ok(isAbsolute(bin), 'Missing pnpm global bin directory');
  const launcher = (host.executable ?? executable)(join(bin, 'conventions'));
  assert.ok(
    !active || active === launcher,
    'Another conventions executable takes precedence at ' + active,
  );
  const packages = JSON.parse(
    host.pnpm(
      ['list', '--global', '--depth', '0', '--json', PACKAGE_NAME],
      pnpmPath,
    ),
  );
  const installed = packages[0]?.dependencies?.[PACKAGE_NAME]?.version;
  assert.ok(!launcher || installed, 'Unrecognized global conventions launcher');
  return { pnpmPath, installed };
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
    assert.ok(host.path, 'Pass the original PATH as CONVENTIONS_HOST_PATH');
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
