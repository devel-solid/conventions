import * as fs from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  decode,
  frontmatter,
  portableKey,
} from '@devel-solid/conventions-utils';

const source = fileURLToPath(new URL('.', import.meta.url));

function identity(bytes, path) {
  const id = frontmatter(decode(bytes, path), path)?.fields.defaultConvention;
  if (typeof id !== 'string' || !id.trim())
    throw new Error('Missing defaultConvention: ' + path);
  return id;
}

export function getDefaultConventions(io = fs) {
  const names = new Set();
  const ids = new Set();
  const rules = [];
  function entries(path) {
    const directory = join(source, path);
    if (!io.lstatSync(directory).isDirectory())
      throw new Error('Unsafe rule directory: ' + path);
    const files = io.readdirSync(directory).sort();
    if (!files.length) throw new Error('Empty rule directory: ' + path);
    const seen = new Set();
    for (const name of files) {
      const key = portableKey(name);
      if (
        !name.trim() ||
        /[\x00-\x1f/]/u.test(name) ||
        name === '.' ||
        name === '..' ||
        seen.has(key)
      )
        throw new Error('Unsafe or duplicate entry: ' + path + '/' + name);
      seen.add(key);
    }
    return files;
  }
  for (const topic of entries('rules')) {
    const directory = 'rules/' + topic;
    for (const filename of entries(directory)) {
      const path = directory + '/' + filename;
      const absolute = join(source, path);
      const stat = io.lstatSync(absolute);
      if (!stat.isFile() || stat.nlink !== 1 || !/^.+\.md$/u.test(filename))
        throw new Error('Unsafe or unexpected rule: ' + path);
      const key = portableKey(filename);
      if (names.has(key)) throw new Error('Duplicate rule filename: ' + path);
      names.add(key);
      const bytes = io.readFileSync(absolute);
      const id = identity(bytes, path);
      if (ids.has(id))
        throw new Error('Duplicate defaultConvention: ' + id + ' in ' + path);
      ids.add(id);
      rules.push({ id, path, bytes });
    }
  }
  return rules;
}
