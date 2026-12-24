import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { validateInputs } from '@devel-solid/conventions-utils';
import { memory } from '@devel-solid/conventions-utils/testing';
import {
  reviewHash,
  REVIEW_POLICY_VERSION,
  run,
  selectConventions,
} from '../../../../src/skills/conventions-optimize/scripts/review-conventions.mjs';
import { frontmatter, normalizeText } from '@devel-solid/conventions-utils';

const path = 'conventions/rules/testing/test-focus.md';
const second = 'conventions/rules/unit/unit-tests.md';
const source =
  '---\ntrigger: [Read when changing tests.]\n---\n\n# Test focus\n\nOne behavior per test.\n';
const secondSource = source.replace('# Test focus', '# Unit tests');
const hash = reviewHash(source, path);
const otherPolicy = String(BigInt(REVIEW_POLICY_VERSION) + 1n);
const receipt = (
  text,
  file = path,
  policy = REVIEW_POLICY_VERSION,
  fingerprint = reviewHash(text, file, policy),
) => text.replace('\n---\n', `\nreviewedHash: "${fingerprint}"\n---\n`);
const select = (state) =>
  selectConventions({ repoRoot: state.root }, { io: state.io });

const single =
  (command) =>
  (state, { dryRun, ...options } = {}) =>
    batch(
      state,
      command,
      JSON.stringify([{ path, expectedHash: hash, ...options }]),
      dryRun ? ['--dry-run'] : [],
    );
const record = single('record');
const invalidate = single('invalidate');

test('default identity survives receipt edits without changing the digest', () => {
  const original = source.replace(
    'trigger:',
    'defaultConvention: conventions-cli\ntrigger:',
  );
  const state = memory({ [path]: original });
  assert.equal(reviewHash(original, path), hash);
  assert.equal(record(state).exitCode, 0);
  assert.equal(state.text(path), receipt(original));
  assert.equal(invalidate(state).exitCode, 0);
  assert.deepEqual(
    frontmatter(state.text(path), path),
    frontmatter(original, path),
  );
  assert.equal(reviewHash(state.text(path), path), hash);
});

test('matching review receipts cannot hide conflicting identities', () => {
  const content = source.replace(
    'trigger:',
    'defaultConvention: conventions-cli\ntrigger:',
  );
  const state = memory({
    [path]: receipt(content),
    [second]: receipt(content.replace('# Test focus', '# Unit tests'), second),
  });
  const { exitCode, result } = select(state);
  assert.equal(exitCode, 2);
  assert.equal(result.skipped.length, 0);
  assert.deepEqual(
    result.candidates.map((entry) => entry.path),
    [path, second],
  );
});

test('review hashes cover semantic frontmatter, body, examples and project-relative path while excluding receipt presentation', () => {
  const stamped = receipt(source);
  for (const same of [
    stamped,
    stamped.replace(hash, '0'.repeat(64)),
    '\uFEFF' + stamped.replaceAll('\n', '\r\n'),
    stamped.replace(
      'trigger: [Read when changing tests.]',
      "trigger: ['Read when changing tests.']",
    ),
  ])
    assert.equal(reviewHash(same, path), hash);
  assert.notEqual(
    reviewHash(source, 'conventions/rules/api\\v2/test-focus.md'),
    reviewHash(source, 'conventions/rules/apiv2/test-focus.md'),
  );
  for (const changed of [
    source.replace('changing tests', 'writing tests'),
    source.replace('# Test focus', '# **Test focus**'),
    source + '\nFor example, separate rejection from success.\n',
  ])
    assert.notEqual(reviewHash(changed, path), hash);
  assert.notEqual(
    reviewHash(source, 'conventions/rules/team/test-focus.md'),
    hash,
  );
});

test('review selection never inspects unrelated skills', () => {
  const state = memory({
    [path]: source,
    '.agents/skills/other/SKILL.md': 'Invalid YAML',
  });
  for (const method of ['info', 'names', 'read']) {
    const original = state.io[method];
    state.io[method] = (file) => {
      assert.ok(!file.startsWith(join(state.root, '.agents')));
      return original(file);
    };
  }
  assert.equal(select(state).exitCode, 0);
  assert.equal(validateInputs(state.root, state.io).length, 1);
});

test('selection is read-only and only matching content plus policy receipts are skipped', () => {
  const fixtures = [
    ['new', source, ['missing-reviewed-hash']],
    [
      'missing-hash',
      receipt(source).replace(/^reviewedHash:.*\n/mu, ''),
      ['missing-reviewed-hash'],
    ],
    ['changed-policy', receipt(source, path, otherPolicy), ['review-changed']],
    [
      'changed-content',
      receipt(source, path, REVIEW_POLICY_VERSION, '0'.repeat(64)),
      ['review-changed'],
    ],
    ['matching', receipt(source), []],
  ];
  for (const [name, text, reasons] of fixtures) {
    const state = memory({ [path]: text, 'AGENTS.md': '# Handwritten root\n' });
    const result = select(state);
    assert.equal(result.exitCode, 0, name);
    const entries = reasons.length
      ? result.result.candidates
      : result.result.skipped;
    assert.equal(entries.length, 1, name);
    assert.deepEqual(entries[0].reasons, reasons, name);
    assert.equal(entries[0].hash, hash, name);
    assert.equal(state.writes.length, 0);
    assert.equal(state.text(path), text);
  }
});

test('invalid input or receipt fields are candidates with diagnostics and can never be skipped', (t) => {
  for (const text of [
    secondSource.replace('trigger:', 'unknown: true\ntrigger:'),
    secondSource.replace('trigger: [Read when changing tests.]', 'trigger: []'),
    receipt(secondSource, second).replace(
      /^reviewedHash:.*$/m,
      'reviewedHash: null',
    ),
    receipt(secondSource, second).replace(
      /^reviewedHash:.*$/m,
      'reviewedHash: "invalid"',
    ),
    secondSource.replace('trigger:', 'reviewPolicyVersion: "1"\ntrigger:'),
    secondSource.replace(
      'Read when changing tests.',
      '"[Other](conventions/rules/testing/test-focus.md)"',
    ),
    new Uint8Array([255]),
  ]) {
    const state = memory({ [path]: receipt(source), [second]: text });
    const { mock } = t.mock.method(state.io, 'read');
    const { exitCode, result } = select(state);
    assert.equal(exitCode, 2);
    assert.deepEqual(
      mock.calls.map((c) => c.arguments[0]),
      [join(state.root, path), join(state.root, second)],
    );
    assert.deepEqual(result.candidates, [
      { path: second, reasons: ['invalid-input'] },
    ]);
    assert.equal(result.skipped.length, 1);
    assert.equal(result.skipped[0].hash, hash);
    assert.equal(result.diagnostics.length, 1);
    assert.equal(result.diagnostics[0].path, second);
    assert.throws(() => validateInputs(state.root, state.io), {
      code: result.diagnostics[0].code,
    });
    assert.equal(state.writes.length, 0);
  }
});

test('record preserves BOM, line endings, trigger comments, body bytes and unrelated files; repeat is idempotent', () => {
  const original =
    '\uFEFF---\r\n# intro\r\ntrigger: ["Read when changing tests."] # retain this\r\n# tail\r\n---\r\n\r\n# Test focus\r\n\r\nOne behavior per test.\r\n';
  const state = memory({ [path]: original, 'notes/other.md': 'Unrelated\r\n' });
  const expectedHash = reviewHash(original, path);
  const preview = record(state, { expectedHash, dryRun: true });
  assert.equal(preview.exitCode, 0);
  assert.equal(preview.result.changes[0].status, 'pending');
  assert.equal(state.writes.length, 0);
  const applied = record(state, { expectedHash });
  assert.equal(applied.exitCode, 0, JSON.stringify(applied.result));
  assert.equal(applied.result.changes[0].status, 'completed');
  const updated = state.text(path);
  assert.equal(updated.replace(/^reviewedHash:.*\r\n/mu, ''), original);
  assert.equal(reviewHash(updated, path), expectedHash);
  assert.equal(state.text('notes/other.md'), 'Unrelated\r\n');
  assert.equal(select(state).result.skipped.length, 1);
  const writes = state.writes.length;
  assert.deepEqual(record(state, { expectedHash }).result.changes, []);
  assert.equal(state.writes.length, writes);
  assert.equal(state.text(path), updated);
});

function checkPreservation(operation, original) {
  const state = memory({ [path]: original });
  const expectedHash = reviewHash(original, path);
  const { exitCode, result } = operation(state, { expectedHash });
  assert.equal(exitCode, 0, JSON.stringify(result));
  const updated = state.text(path);
  assert.equal(reviewHash(updated, path), expectedHash);
  const body = (text) =>
    frontmatter(normalizeText(text.replace(/^\uFEFF/u, '')), path).body;
  assert.equal(body(updated), body(original));
  assert.equal(updated.startsWith('\uFEFF'), original.startsWith('\uFEFF'));
  for (const comment of original.match(/# [^#\r\n]+/gu) ?? [])
    assert.ok(updated.includes(comment.trimEnd()), comment);
  const { skipped, candidates } = select(state).result;
  assert.equal((operation === record ? skipped : candidates).length, 1);
}

test('flow mappings, block triggers and existing receipt comments survive recording without content changes', () => {
  for (const original of [
    '---\n{trigger: ["Read when changing tests."]}\n---\n\n# Test focus\n\nOne behavior per test.\n',
    '---\n{trigger: ["Read when changing tests."], reviewedHash: "' +
      '0'.repeat(64) +
      '",}\n---\n\n# Test focus\n',
    '---\ntrigger:\n  - >-\n    Read when changing\n    tests.\n# trailing comment\n... # document end\n---\n\n# Test focus\n',
    '---\ntrigger: [Read when changing tests.]\nreviewedHash: "' +
      '0'.repeat(64) +
      '" # fingerprint note\n# policy note\n---\n\n# Test focus\n',
  ])
    checkPreservation(record, original);
});

test('recording changes only the digest in a block scalar with a header comment', () => {
  const stale = 'a'.repeat(64);
  for (const style of ['|-', '>-']) {
    const original = receipt(source, path, REVIEW_POLICY_VERSION, stale)
      .replace(`"${stale}"`, `${style} # keep this note\n  ${stale}`)
      .replaceAll('\n', '\r\n');
    const state = memory({ [path]: original });
    assert.equal(record(state).exitCode, 0);
    assert.equal(state.text(path), original.replace(stale, hash));
  }
});

test('recording updates existing review fields with bare CR and mixed line endings without changing other bytes', () => {
  for (const original of [
    '---\rtrigger: [Read when changing tests.]\r---\r\r# Test focus\r\rBody.\r',
    '\uFEFF---\rtrigger: [Read when changing tests.] # keep\rreviewedHash: "' +
      '0'.repeat(64) +
      '"\r---\r\r# Test focus\r\rBody.\r',
    '---\ntrigger: [Read when changing tests.] # keep\r---\n\n# Test focus\rBody.\n',
    '---\n  trigger: [Read when changing tests.]\n---\n\n# Test focus\n\nBody.\n',
    '---\n trigger:\n   - |-\n     Read when changing tests.\n---\n\n# Test focus\n',
  ])
    checkPreservation(record, original);
});

test('explicit invalidation reopens a matching receipt without changing the reviewed content', () => {
  const state = memory({
    [path]: receipt(source),
    'notes/unrelated.md': 'Keep.',
  });
  const selection = select(state).result;
  assert.equal(selection.skipped.length, 1);
  const expectedHash = selection.skipped[0].hash;
  const preview = invalidate(state, {
    expectedHash,
    dryRun: true,
  });
  assert.equal(preview.exitCode, 0);
  assert.equal(preview.result.command, 'invalidate');
  assert.equal(preview.result.changes[0].status, 'pending');
  assert.equal(state.writes.length, 0);
  assert.equal(select(state).result.skipped.length, 1);
  const applied = invalidate(state, { expectedHash });
  assert.equal(applied.exitCode, 0, JSON.stringify(applied.result));
  assert.equal(applied.result.changes[0].status, 'completed');
  const updated = state.text(path);
  assert.equal(reviewHash(updated, path), hash);
  const fields = frontmatter(updated, path).fields;
  assert.ok(!Object.hasOwn(fields, 'reviewedHash'));
  assert.ok(!Object.hasOwn(fields, 'reviewPolicyVersion'));
  assert.deepEqual(select(state).result.candidates[0].reasons, [
    'missing-reviewed-hash',
  ]);
  assert.equal(state.text('notes/unrelated.md'), 'Keep.');
  const writes = state.writes.length;
  assert.deepEqual(invalidate(state).result.changes, []);
  assert.equal(state.writes.length, writes);
});

test('invalidation preserves YAML comments, flow syntax, explicit keys, block triggers, BOM and line endings', () => {
  const zero = '0'.repeat(64);
  for (const original of [
    '\uFEFF---\r\ntrigger: [Read.] # trigger comment\r\nreviewedHash: "' +
      zero +
      '" # fingerprint note\r\n# policy note\r\n---\r\n\r\n# Test focus\r\nBody.\r\n',
    '---\rtrigger: [Read.]\rreviewedHash: "' +
      zero +
      '" # fingerprint note # policy note\r---\r# Test focus\rBody.\r',
    '---\n{reviewedHash: "' +
      zero +
      '", # fingerprint note\ntrigger: ["Read, yes."] # policy note\n,}\n---\n# Test focus\n',
    '---\n{trigger: ["Read."], ? reviewedHash: "' +
      zero +
      '"}\n---\n# Test focus\n',
    '---\n? reviewedHash\n: "' +
      zero +
      '" # fingerprint note\n? trigger\n: [Read.]\n# policy note\n---\n# Test focus\n',
    '---\ntrigger:\n - |-\n   Read.\nreviewedHash: "' +
      zero +
      '" # fingerprint note\n# policy note\n---\n# Test focus\n',
    '---\n  trigger:\n    - >-\n      Read\n      when testing.\n  reviewedHash: "' +
      zero +
      '" # fingerprint note\n  # policy note\n... # document end\n---\n# Test focus\n',
    '---\ntrigger: [Read.]\nreviewedHash: # policy note\n  "' +
      zero +
      '" # value note\n---\n# Test focus\n',
  ])
    checkPreservation(invalidate, original);
});

test('invalidation rejects stale expectations, removed files, unsafe targets and concurrent edits', () => {
  for (const options of [
    { expectedHash: '0'.repeat(64) },
    { expectedHash: reviewHash(source, path, otherPolicy) },
    { path: '../outside.md' },
    { path: 'conventions/rules/../outside.md' },
  ]) {
    const state = memory({ [path]: receipt(source) });
    assert.equal(invalidate(state, options).exitCode, 2);
    assert.equal(state.writes.length, 0);
  }
  const removed = memory();
  assert.equal(
    invalidate(removed).result.diagnostics[0].code,
    'SOURCE_MISSING',
  );
  assert.equal(removed.writes.length, 0);
  for (const override of [{ kind: 'link' }, { nlink: 2 }, { kind: 'other' }]) {
    const state = memory();
    state.put(path, receipt(source), override);
    assert.equal(invalidate(state).exitCode, 2);
    assert.equal(state.writes.length, 0);
  }
  checkConcurrentEdit(invalidate, receipt(source));
});

test('moving a rule between topics makes its existing receipt stale', () => {
  const moved = 'conventions/rules/team/test-focus.md';
  const state = memory({ [moved]: receipt(source) });
  const { exitCode, result } = select(state);
  assert.equal(exitCode, 0);
  assert.deepEqual(result.skipped, []);
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].path, moved);
  assert.deepEqual(result.candidates[0].reasons, ['review-changed']);
  assert.equal(result.candidates[0].hash, reviewHash(source, moved));
  assert.equal(state.writes.length, 0);
});

test('stale hashes, moved paths and removed conventions do not receive receipts', () => {
  const state = memory({
    [path]: source.replace('One behavior', 'A single behavior'),
  });
  assert.equal(record(state).result.diagnostics[0].code, 'STALE_REVIEW');
  assert.equal(state.writes.length, 0);
  const moved = 'conventions/rules/team/test-focus.md';
  state.nodes.delete(join(state.root, path));
  state.put(moved, source);
  assert.equal(
    record(state, { path: moved }).result.diagnostics[0].code,
    'STALE_REVIEW',
  );
  assert.equal(record(state).result.diagnostics[0].code, 'SOURCE_MISSING');
  assert.equal(state.writes.length, 0);
});

test('the policy participates in the fingerprint independently of package releases', () => {
  const state = memory({ [path]: source });
  const expectedHash = reviewHash(source, path, otherPolicy);
  assert.notEqual(hash, expectedHash);
  assert.equal(
    record(state, { expectedHash }).result.diagnostics[0].code,
    'STALE_REVIEW',
  );
  assert.equal(state.writes.length, 0);
  assert.equal(record(state).exitCode, 0);
  assert.deepEqual(
    Object.keys(frontmatter(state.text(path), path).fields).sort(),
    ['reviewedHash', 'trigger'],
  );
});

function checkConcurrentEdit(operation, original) {
  const state = memory({ [path]: original });
  const write = state.io.writeExclusive;
  const concurrent = original.replace(
    'One behavior',
    'A newly clarified behavior',
  );
  state.io.writeExclusive = (file, content) => {
    write(file, content);
    state.put(path, concurrent);
  };
  const result = operation(state);
  assert.equal(result.exitCode, 3);
  assert.equal(result.result.diagnostics[0].code, 'DESTINATION_CHANGED');
  assert.equal(result.result.changes[0].status, 'pending');
  assert.equal(state.text(path), concurrent);
  assert.ok(![...state.nodes.keys()].some((file) => file.endsWith('.tmp')));
}

test('a concurrent edit during atomic recording is retained and the temporary file is removed', () => {
  checkConcurrentEdit(record, source);
});

test('unsafe paths, aliases, linked targets and installed-package roots are rejected before recording', () => {
  for (const invalid of [
    'conventions/rules/test-focus.md',
    'conventions/rules/team/testing/test-focus.md',
  ]) {
    const state = memory({ [invalid]: source });
    for (const operation of [record, invalidate])
      assert.equal(
        operation(state, { path: invalid }).result.diagnostics[0].code,
        'REVIEW_PATH',
      );
    assert.deepEqual(state.writes, []);
  }
  for (const unsafe of [
    '../outside.md',
    'conventions/rules/../outside.md',
    '/absolute.md',
    'conventions/rules//test-focus.md',
    'conventions/rules-other/test-focus.md',
    'conventions/rules/testing/test-focus.txt',
  ]) {
    const state = memory({ [path]: source });
    assert.equal(record(state, { path: unsafe }).exitCode, 2, unsafe);
    assert.equal(state.writes.length, 0);
  }
  for (const override of [{ kind: 'link' }, { nlink: 2 }, { kind: 'other' }]) {
    const state = memory();
    state.put(path, source, override);
    assert.equal(select(state).exitCode, 2);
    assert.equal(record(state).exitCode, 2);
    assert.equal(state.writes.length, 0);
  }
  const aliased = memory({
    [path]: source,
    'conventions/rules/testing/TEST-FOCUS.md': source,
  });
  const invalid = select(aliased);
  assert.equal(invalid.exitCode, 2);
  assert.throws(() => validateInputs(aliased.root, aliased.io), {
    code: invalid.result.diagnostics[0].code,
  });
  assert.equal(record(aliased).exitCode, 2);
  assert.equal(aliased.writes.length, 0);
  const installed = memory({
    'node_modules/@devel-solid/conventions/package.json': JSON.stringify({
      name: '@devel-solid/conventions',
      bin: { conventions: 'dist/cli.js' },
    }),
  });
  assert.equal(
    selectConventions(
      {
        repoRoot: join(installed.root, 'node_modules/@devel-solid/conventions'),
      },
      { io: installed.io },
    ).result.diagnostics[0].code,
    'PACKAGE_TARGET',
  );
  assert.equal(installed.writes.length, 0);
});

test('select handles empty trees and operational read errors without writes', () => {
  const empty = memory();
  assert.deepEqual(select(empty).result.candidates, []);
  assert.equal(empty.writes.length, 0);
  const state = memory({ [path]: source });
  state.io.read = () => {
    throw new Error('Injected read failure');
  };
  const result = select(state);
  assert.equal(result.exitCode, 3);
  assert.deepEqual(result.result.candidates, [
    { path, reasons: ['invalid-input'] },
  ]);
  assert.equal(state.writes.length, 0);
});

test('private CLI rejects malformed, repeated and operation-incompatible options', () => {
  const state = memory({ [path]: source });
  for (const args of [
    [],
    ['unknown'],
    ['select', '--dry-run'],
    ['select', '--path', path],
    ['select', '--expected-hash', hash],
    ['select', '--expected-policy-version', '1'],
    ['select', '--repo-root', ''],
    ['record'],
    ['record', '--path', path],
    ['record', '--path', path, '--expected-hash', 'bad'],
    [
      'record',
      '--repo-root',
      state.root,
      '--path',
      path,
      '--expected-hash',
      hash,
    ],
    ['select', '--json', '--json'],
    ['select', '--unknown'],
    ['record', '--dry-run=false'],
    ['select', '--review-policy-version', '2'],
  ]) {
    const result = run(args, { io: state.io });
    assert.equal(result.exitCode, 2, args.join(' '));
    assert.equal(state.writes.length, 0);
  }
  assert.equal(
    run(['select', '--repo-root', state.root, '--json'], { io: state.io })
      .exitCode,
    0,
  );
});

const items = [
  { path: second, expectedHash: reviewHash(secondSource, second) },
  { path, expectedHash: hash },
];
function batch(state, command, input, options = []) {
  return run([command, '--repo-root', state.root, '--json', ...options], {
    io: state.io,
    readInput: () => input,
  });
}
test('JSON batches preview, apply in path order and repeat safely', () => {
  const state = memory({
    [path]: source,
    [second]: secondSource,
    'AGENTS.md': 'keep',
  });
  for (const command of ['record', 'invalidate']) {
    const input = JSON.stringify(items);
    const before = state.writes.length;
    const preview = batch(state, command, input, ['--dry-run']);
    assert.equal(preview.exitCode, 0);
    assert.deepEqual(
      preview.result.changes.map((i) => i.status),
      ['pending', 'pending'],
    );
    assert.equal(state.writes.length, before);
    const applied = batch(state, command, input);
    assert.equal(applied.exitCode, 0);
    assert.deepEqual(
      applied.result.changes.map((i) => [i.path, i.status]),
      [
        [path, 'completed'],
        [second, 'completed'],
      ],
    );
    assert.deepEqual(batch(state, command, input).result.changes, []);
    assert.equal(
      select(state).result.skipped.length,
      command === 'record' ? 2 : 0,
    );
    assert.equal(state.text('AGENTS.md'), 'keep');
  }
});
test('review batches cannot stamp the same filename under different topics', () => {
  const duplicate = 'conventions/rules/team/test-focus.md';
  const state = memory({ [path]: source, [duplicate]: source });
  const targets = [path, duplicate].map((file) => ({
    path: file,
    expectedHash: reviewHash(source, file),
  }));
  const response = batch(state, 'record', JSON.stringify(targets));
  assert.equal(response.exitCode, 2);
  const [issue] = response.result.diagnostics;
  assert.equal(issue.code, 'DUPLICATE_CONVENTION_FILENAME');
  assert.ok(issue.message.includes(path));
  assert.ok(issue.message.includes(duplicate));
  assert.deepEqual(state.writes, []);
});
test('malformed or stale batches fail before writes, including a bad second item', () => {
  const good = items[1];
  for (const input of [
    '',
    '{',
    '{}',
    '[]',
    '[null]',
    ...[
      good,
      { ...good, path: path.toUpperCase() },
      { ...good, extra: true },
      { ...good, path: '../test.md' },
      { ...good, expectedHash: 'bad' },
      { ...good, path: second },
      {
        path: second,
        expectedHash: reviewHash(secondSource, second, otherPolicy),
      },
      { ...good, path: 'conventions/rules/testing/missing.md' },
    ].map((bad) => JSON.stringify([good, bad])),
  ]) {
    const state = memory({ [path]: source, [second]: secondSource });
    assert.equal(batch(state, 'record', input).exitCode, 2, input);
    assert.equal(state.writes.length, 0);
  }
});
test('duplicate JSON members in any target block the entire review batch', () => {
  const state = memory({ [path]: source, [second]: secondSource });
  for (const command of ['record', 'invalidate']) {
    if (command === 'invalidate')
      assert.equal(batch(state, 'record', JSON.stringify(items)).exitCode, 0);
    const before = state.writes.length;
    for (const duplicate of [
      '"path":"conventions/rules/testing/missing.md"',
      '"expectedHash":"bad"',
      '"p\\u0061th":"other"',
      '"expectedHash":' + JSON.stringify(items[1].expectedHash),
    ]) {
      const input = JSON.stringify(items).replace(
        '},{',
        '},{' + duplicate + ',',
      );
      for (const options of [[], ['--dry-run']]) {
        const response = batch(state, command, input, options);
        assert.equal(response.exitCode, 2);
        assert.match(response.result.diagnostics[0].message, /duplicate/i);
        assert.deepEqual(response.result.changes, []);
        assert.equal(state.writes.length, before);
      }
    }
  }
});
test('partial batch preserves concurrent work and distinguishes pending writes', () => {
  const state = memory({ [path]: source, [second]: secondSource });
  const rename = state.io.rename;
  state.io.rename = (from, to) => {
    rename(from, to);
    state.put(second, 'new work');
  };
  const response = batch(state, 'record', JSON.stringify(items));
  assert.equal(response.exitCode, 3);
  assert.deepEqual(
    response.result.changes.map((i) => i.status),
    ['completed', 'pending'],
  );
  assert.equal(state.text(second), 'new work');
  assert.equal(select(state).result.skipped.length, 1);
});
