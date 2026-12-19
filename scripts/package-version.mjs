import assert from 'node:assert/strict';

export function components(version) {
  assert.match(
    version,
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u,
    'Expected a numeric X.Y.Z release',
  );
  const parts = version.split('.').map(Number);
  assert.ok(
    parts.every(Number.isSafeInteger),
    'Version component out of range',
  );
  return parts;
}

export function increases(before, after) {
  const base = components(before),
    next = components(after);
  const index = next.findIndex((part, i) => part !== base[i]);
  if (index < 0) return false;
  assert.ok(
    next[index] > base[index],
    `Version regression: ${before} -> ${after}`,
  );
  return true;
}
