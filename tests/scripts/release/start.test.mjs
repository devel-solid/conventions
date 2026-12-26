import test from 'node:test';
import assert from 'node:assert/strict';
import { publisher, base, createRepository } from './release-fixtures.mjs';
import { branchRules, createPreflight } from './preflight.mjs';

test('reject access errors without disclosing output and report tool, origin and hook drift before proceeding', (t) => {
  const repository = createRepository();
  const { invoke, write } = publisher(t);
  const start = (patch, error) =>
    invoke('release:start', [], patch, error).calls;
  for (const k of ['gh auth status', 'gh repo view', 'pnpm --version'])
    start({ [k]: null }, /failed/);
  for (const p of [
    { viewerPermission: 'READ' },
    { isArchived: true },
    { nameWithOwner: 'other' },
  ])
    start({ 'gh repo view': { ...repository, ...p } }, /write access/);
  const inactive = { 'git rev-parse --git-path hooks': '.git/hooks' };
  assert.ok(
    !start(inactive, /Inactive/).some((c) => c.startsWith('git config')),
  );
  const rejectLocally = (patch) =>
    assert.ok(!start(patch, /pinned|origin/).some((c) => c.startsWith('gh')));
  rejectLocally({ 'git remote get-url --push': 'other' });
  rejectLocally({ 'pnpm --version': '11' });
  write('.nvmrc', '20');
  rejectLocally({});
});

test('start reads the protected main revision and each endpoint once', (t) => {
  const { responses } = createPreflight();
  const { invoke } = publisher(t);
  const { result, calls } = invoke('release:start', [], responses);
  assert.equal(result.main, base);
  const requests = calls.filter((c) => c.startsWith('gh'));
  assert.equal(requests.length, 6);
  assert.equal(new Set(requests).size, requests.length);
  assert.ok(requests.includes(branchRules));
});

test('an additional package blocks release discovery before contacting GitHub', (t) => {
  const { invoke, write } = publisher(t);
  write(
    'unexpected/package.json',
    JSON.stringify({ name: 'other', private: true }),
  );
  const { calls } = invoke(
    'release:start',
    [],
    {},
    /only the root package.json/,
  );
  assert.ok(!calls.some((c) => c.startsWith('gh ')));
});
