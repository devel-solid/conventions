import { basename } from 'node:path';
import { digest } from '@devel-solid/conventions-utils';
import { validateProductResources } from './resources.mjs';

export function compose(version, skills, defaults) {
  const inventory = {
    version,
    defaults: defaults.map(({ id, path, bytes }) => ({
      id,
      path,
      hash: digest(bytes),
    })),
    skills: Object.fromEntries(
      Object.entries(skills).map(([id, files]) => [
        id,
        Object.fromEntries(
          Object.entries(files).map(([path, bytes]) => [path, digest(bytes)]),
        ),
      ]),
    ),
  };
  const resources = {
    inventory,
    skills,
    conventions: Object.fromEntries(
      defaults.map(({ path, bytes }) => [basename(path), bytes]),
    ),
  };
  validateProductResources(resources);
  return resources;
}
