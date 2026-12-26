import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { relative, dirname, basename } from 'node:path';
import { test } from 'node:test';
import { getDefaultConventions } from '../../../src/default-conventions/index.mjs';

function rule(id) {
  return Buffer.from(
    `---\ndefaultConvention: ${id}\ntrigger: [Read for tests.]\n---\n\n# ${id}\n\nJoão\n`,
  );
}

function fixture() {
  const root = new URL('../../../src/default-conventions/', import.meta.url);
  const local = (file) => relative(fileURLToPath(root), file);
  const files = new Map([
    ['rules', null],
    ['rules/a', null],
    ['rules/a/sample.md', rule('sample')],
  ]);
  const io = {
    readdirSync: (dir) =>
      [...files.keys()]
        .filter((key) => dirname(key) === local(dir))
        .map((key) => basename(key)),
    lstatSync(file) {
      const value = files.get(local(file));
      return {
        isDirectory: () => value === null,
        isFile: () => Buffer.isBuffer(value),
        nlink: value?.nlink ?? 1,
      };
    },
    readFileSync: (file) => files.get(local(file)),
  };
  return { files, read: () => getDefaultConventions(io) };
}

test('the shipped defaults retain their identities and original bytes', () => {
  const defaults = getDefaultConventions();
  for (const id of ['conventions-cli', 'conventions-usage']) {
    const path = 'rules/conventions/' + id + '.md';
    assert.deepEqual(
      defaults.find((r) => r.id === id),
      {
        id,
        path,
        bytes: readFileSync(
          new URL('../../../src/default-conventions/' + path, import.meta.url),
        ),
      },
    );
  }
});

test('the CLI template uses the project development dependency for all operations', () => {
  const cli = getDefaultConventions()
    .find(({ id }) => id === 'conventions-cli')
    .bytes.toString('utf8');
  assert.match(cli, /`pnpm add -D @devel-solid\/conventions`/);
  assert.match(cli, /`pnpm exec conventions install`/);
  assert.match(cli, /`pnpm exec conventions doctor --fix`/);
  assert.doesNotMatch(cli, /--global|`conventions (install|doctor)/);
});

test('the usage template names the two editing skills and CLI health checks', () => {
  const usage = getDefaultConventions()
    .find(({ id }) => id === 'conventions-usage')
    .bytes.toString('utf8');
  assert.match(usage, /`pnpm exec conventions doctor`/);
  assert.match(usage, /`pnpm exec conventions doctor --fix`/);
  assert.deepEqual([...new Set(usage.match(/`conventions-[a-z-]+`/g))].sort(), [
    '`conventions-optimize`',
    '`conventions-write`',
  ]);
});

test('a new topic and rule are discovered without registration', () => {
  const { read, files } = fixture();
  const bytes = rule('second');
  files.set('rules/b', null).set('rules/b/example.md', bytes);
  assert.deepEqual(read()[1], {
    id: 'second',
    path: 'rules/b/example.md',
    bytes,
  });
  files.set('rules/b/example.md', rule('sample'));
  assert.throws(read, /Duplicate defaultConvention/);
  files.delete('rules/b/example.md');
  files.set('rules/b/Sample.md', bytes);
  assert.throws(read, /Duplicate rule filename/);
  files.set('rules/a/café.md', rule('third')).delete('rules/b/Sample.md');
  files.set('rules/b/cafe\u0301.md', bytes);
  assert.throws(read, /Duplicate rule filename/);
});

test('missing, nested, stray and linked entries block discovery', () => {
  for (const [path, value] of [
    ['rules', undefined],
    ['rules/a', 'link'],
    ['rules/flat.md', rule('flat')],
    ['rules/a/sample.md', 'link'],
    ['rules/a/sample.md', Object.assign(rule('sample'), { nlink: 2 })],
    ['rules/a/nested', null],
    ['rules/a/extra.txt', rule('extra')],
    ['rules/A', null],
  ]) {
    const { files, read } = fixture();
    files.set(path, value);
    assert.throws(read, /Unsafe/);
  }
  const { files, read } = fixture();
  files.delete('rules/a/sample.md');
  assert.throws(read, /Empty/);
});

test('identities require valid UTF-8, unambiguous YAML and a nonempty string', () => {
  for (const bytes of [
    Buffer.from([255]),
    Buffer.from('no header'),
    rule('null'),
    rule('""'),
    rule('duplicate\ndefaultConvention: other'),
    rule('&x first\nother: *x'),
  ]) {
    const { files, read } = fixture();
    files.set('rules/a/sample.md', bytes);
    assert.throws(read);
  }
});

test('defaults decode the same frontmatter across line endings and preserve original bytes', () => {
  const { files, read } = fixture();
  for (const eol of ['\r', '\r\n', '\n']) {
    const bytes = Buffer.from(
      '\uFEFF' + rule('sample').toString().replaceAll('\n', eol),
    );
    const expected = Buffer.from(bytes);
    files.set('rules/a/sample.md', bytes);
    assert.deepEqual(read(), [
      { path: 'rules/a/sample.md', id: 'sample', bytes: expected },
    ]);
  }
  files.set('rules/a/sample.md', rule('!!str sample'));
  assert.throws(read, { code: 'YAML', path: 'rules/a/sample.md' });
});
