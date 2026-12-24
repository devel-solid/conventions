import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';

function copyBytes(content) {
  if (typeof content === 'string') return new TextEncoder().encode(content);
  return Buffer.isBuffer(content) ? Buffer.from(content) : content.slice();
}

export function memory(files = {}) {
  const root = resolve('unit-project');
  const nodes = new Map();
  const writes = [];
  function directory(path) {
    const parent = dirname(path);
    if (parent !== path) directory(parent);
    if (!nodes.has(path)) nodes.set(path, { kind: 'directory', nlink: 1 });
  }
  directory(root);
  function put(path, content, overrides = {}) {
    const absolute = join(root, path);
    directory(dirname(absolute));
    nodes.set(absolute, {
      kind: 'file',
      nlink: 1,
      ...overrides,
      data: copyBytes(content),
    });
  }
  for (const [path, content] of Object.entries(files)) put(path, content);
  const io = {
    info: (path) => {
      const node = nodes.get(path);
      return node && { kind: node.kind, nlink: node.nlink };
    },
    names: (path) =>
      [...nodes.keys()]
        .filter((key) => key !== path && dirname(key) === path)
        .map((key) => key.slice(path.length + 1)),
    read: (path) => {
      const node = nodes.get(path);
      assert.equal(node?.kind, 'file', path);
      return copyBytes(node.data);
    },
    mkdir: (path) => {
      assert.equal(nodes.get(dirname(path))?.kind, 'directory');
      assert.equal(nodes.has(path), false);
      writes.push(['mkdir', path]);
      nodes.set(path, { kind: 'directory', nlink: 1 });
    },
    writeExclusive: (path, content) => {
      assert.equal(nodes.has(path), false);
      writes.push(['write', path]);
      nodes.set(path, { kind: 'file', nlink: 1, data: copyBytes(content) });
    },
    rename: (from, to) => {
      writes.push(['rename', to]);
      nodes.set(to, nodes.get(from));
      nodes.delete(from);
    },
    unlink: (path) => {
      writes.push(['unlink', path]);
      nodes.delete(path);
    },
    rmdir: (path) => {
      assert.equal(io.names(path).length, 0);
      writes.push(['rmdir', path]);
      nodes.delete(path);
    },
  };
  const text = (path) =>
    Buffer.from(io.read(join(root, path))).toString('utf8');
  return { root, io, nodes, writes, put, text };
}
