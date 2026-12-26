import assert from 'node:assert/strict';
import { createProgram } from './commands.mjs';
import { moduleNodes } from './modules.mjs';

function findGroup(name) {
  return createProgram().commands.find((item) => item.name() === name);
}

function checkExecutable(name, [group, operation], at) {
  if (name === 'pnpm') return;
  const message = at + ' must use pnpm tools';
  assert(!/^tools(?:-|$)/u.test(name), message);
  if (group && operation)
    assert(
      !findGroup(group)?.commands.some((item) => item.name() === operation),
      message,
    );
}

function checkPnpm(args, at) {
  let offset = args[0] === '--silent' ? 1 : 0;
  if (['ci', 'version', '--version'].includes(args[offset])) return;
  if (args[offset] === 'run') offset++;
  const [script, group, operation, extra] = args.slice(offset);
  assert.equal(script, 'tools', at + ' must use pnpm tools');
  if (group === '--help' && !operation) return;
  const selected = findGroup(group);
  if (operation === '--help' && !extra && selected) return;
  const command = [script, group, operation].filter(Boolean).join(' ');
  assert(
    selected?.commands.some((item) => item.name() === operation),
    at + ' calls invalid command ' + command,
  );
}

function checkPaths(text, at) {
  assert(
    !/\b(?:tools\/(?!utils\/)|packages\/|scripts\/)[^\s]*\.mjs\b/u.test(text),
    at + ' must use pnpm tools',
  );
}

export function checkInvocation(text, at) {
  checkPaths(text, at);
  for (const [, name, args] of text.matchAll(
    /(?:^|[;&|(])\s*(?:exec\s+)?([\w-]+)(?=[\s;&|)]|$)(?=([^\n;&|)]*))/gmu,
  ))
    checkExecutable(name, args.trim().split(/\s+/u), at);
  // A lookahead also finds nested pnpm calls in command substitutions.
  for (const [, args] of text.matchAll(
    /(?:^|[\s;&|(])pnpm[ \t]+(?=([^\n;&|)]*))/gu,
  ))
    checkPnpm(args.trim().split(/\s+/u), at);
}

function argument(node) {
  if (node?.type === 'StringLiteral') return node.value;
  if (node?.type === 'TemplateLiteral')
    return node.quasis.map((part) => part.value.cooked).join('<dynamic>');
  return '<dynamic>';
}

export function checkBootstrap(text, file) {
  for (const node of moduleNodes(text, file)) {
    const at = file + ':' + node.loc.start.line;
    if (node.type === 'StringLiteral') checkPaths(node.value, at);
    if (node.type === 'TemplateElement') checkPaths(node.value.raw, at);
    if (node.type !== 'CallExpression') continue;
    const [first, args] = node.arguments;
    const command = argument(first);
    if (
      ['exec', 'execSync'].includes(
        node.callee.name ?? node.callee.property?.name,
      )
    )
      checkInvocation(command, at);
    if (command !== 'pnpm') {
      checkExecutable(command, args?.elements?.map(argument) ?? [], at);
      continue;
    }
    assert.equal(
      args?.type,
      'ArrayExpression',
      at + ' requires literal pnpm arguments',
    );
    checkPnpm(args.elements.map(argument), at);
  }
}
