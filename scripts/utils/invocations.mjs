import assert from 'node:assert/strict';
import { basename, normalize } from 'node:path/posix';

function checkPnpm(args, at, scripts = {}) {
  let offset = args[0] === '--silent' ? 1 : 0;
  if (
    ['ci', 'version', '--version', 'view', 'publish', 'pack'].includes(
      args[offset],
    )
  )
    return;
  if (args[offset] === 'run') {
    offset++;
    if (offset === args.length) return;
  }
  const name = args[offset];
  assert(
    name && Object.hasOwn(scripts, name),
    at + ' calls invalid command ' + (name ?? '(missing)'),
  );
}

function checkPath(path, at) {
  const file = normalize(path);
  if (/(?:^|\/)(?:skills\/[^/]+|tests)\/scripts\//u.test(file)) return;
  if (/(?:^|\/)scripts\/(?:dev|ci|release)\/.+\.mjs\b/u.test(file))
    assert.fail(at + ' must use pnpm instead of ' + path);
}

export function checkInvocation(text, at, scripts) {
  const shell = text.replace(/\\\n/gu, ' ').replace(/^\s*#.*$/gmu, '');
  for (const path of shell.split(/[\s"'=;|()]+/u))
    if (path.includes('.mjs')) checkPath(path, at);
  // Look ahead so a command substitution cannot hide a second call.
  for (const [, args] of shell.matchAll(
    /(?:^|[\s;&|(\x60]|(?:sh|bash)\s+-c\s+["'])(?:[\w./-]+\/)?pnpm(?=[ \t]+([^\n;&|)\x60]*))/gu,
  )) {
    const words = args
      .trim()
      .split(/\s+/u)
      .map((word) => word.replace(/^["']|["']$/gu, ''));
    checkPnpm(words, at, scripts);
  }
  for (const [, name] of shell.matchAll(
    /(?:^|[;&|(])\s*(?:exec\s+)?((?:dev|ci|release):[\w:-]+)/gmu,
  ))
    assert.fail(at + ' must use pnpm for ' + name);
}

function argument(node) {
  if (node?.type === 'StringLiteral') return node.value;
  if (node?.type === 'TemplateLiteral')
    return node.quasis.map((part) => part.value.cooked).join('<dynamic>');
  return '<dynamic>';
}

export function checkInvocationNode(node, file, scripts) {
  const at = file + ':' + node.loc.start.line;
  // Programs may store the executable path in a variable. Tests also contain
  // source examples and archive fixtures, so inspect only their calls.
  if (
    !file.startsWith('tests/') &&
    (node.type === 'StringLiteral' || node.type === 'TemplateLiteral')
  ) {
    const path = argument(node);
    if (path.includes('.mjs')) checkPath(path, at);
    return;
  }
  if (node.type !== 'CallExpression' && node.type !== 'OptionalCallExpression')
    return;
  const method =
    node.callee.name ??
    node.callee.property?.name ??
    node.callee.property?.value;
  const [first, second] = node.arguments;
  const executable = argument(first);
  const launch = [
    'spawn',
    'spawnSync',
    'execFile',
    'execFileSync',
    'fork',
    'run',
  ].includes(method);
  if (['exec', 'execSync'].includes(method))
    return checkInvocation(executable, at, scripts);

  const program = basename(executable);
  if (
    method === 'pnpm' ||
    (program === 'pnpm' && (launch || second?.type === 'ArrayExpression'))
  ) {
    const args = method === 'pnpm' ? first : second;
    assert.equal(
      args?.type,
      'ArrayExpression',
      at + ' requires literal pnpm arguments',
    );
    return checkPnpm(args.elements.map(argument), at, scripts);
  }
  if (!launch) return;
  checkPath(executable, at);
  if (/^(?:dev|ci|release):/u.test(program)) {
    assert(
      method === 'run' && file.startsWith('tests/'),
      at + ' must use pnpm for ' + executable,
    );
    checkPnpm([program], at, scripts);
  }
  const args = second?.elements?.map(argument) ?? [];
  for (const path of args) checkPath(path, at);
  if (['sh', 'bash'].includes(program) && args[0] === '-c')
    checkInvocation(args[1] ?? '', at, scripts);
}
