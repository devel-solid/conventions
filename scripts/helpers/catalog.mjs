export function localSkills() {
  return ['.agents/skills/conventions-publish'];
}

export function commandPath(scripts, name) {
  if (
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*:[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(
      name,
    ) ||
    scripts[name] !== 'node scripts/run.mjs'
  )
    throw new Error(
      'Expected a registered namespace:operation in npm_lifecycle_event, got ' +
        name,
    );
  return 'scripts/commands/' + name.replace(':', '/') + '.mjs';
}
