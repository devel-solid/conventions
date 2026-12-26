import assert from 'node:assert/strict';
import { isBuiltin } from 'node:module';
import { dirname, join } from 'node:path/posix';
import { checkInvocationNode } from './invocations.mjs';
import { parsers } from 'prettier/plugins/babel';

function* nodes(node, evaluating = false) {
  if (!node?.type) return;
  yield node;
  // Methods and instance fields defer their bodies, but their computed keys
  // run with the surrounding definition. Static fields and blocks run in full.
  if (
    evaluating &&
    (/Function|Method$/u.test(node.type) ||
      (node.type.startsWith('Class') &&
        node.type.endsWith('Property') &&
        !node.static))
  ) {
    if (node.computed) yield* nodes(node.key, true);
    return;
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const child of value) yield* nodes(child, evaluating);
    } else if (value?.type) yield* nodes(value, evaluating);
  }
}

function parseModule(source, file) {
  try {
    const { program, errors } = parsers.babel.parse(source);
    if (errors.length) throw errors[0];
    return program;
  } catch (error) {
    throw new SyntaxError(file + ': ' + error.message, { cause: error });
  }
}

function isProgram(path) {
  return path.startsWith('scripts/') && !path.startsWith('scripts/utils/');
}

function checkModule(file, source, pkg, files) {
  const product = file.startsWith('src/');
  const test = file.startsWith('tests/');
  const at = pkg.name + '/' + file;
  if (file.endsWith('.test.mjs')) {
    assert(
      /^tests\/(?:src|scripts)\//u.test(file),
      at + ' belongs in tests/src/ or tests/scripts/',
    );
    const target = file
      .replace(/^tests\//u, '')
      .replace(/\.test\.mjs$/u, '.mjs');
    assert(
      files.has(target) || /^\/\/ Resource test: \S/u.test(source),
      at + ' must mirror ' + target,
    );
  }
  const program = parseModule(source, at);
  if (isProgram(file))
    for (const statement of program.body)
      assert(
        !statement.type.startsWith('Export'),
        at + ' must not export bindings',
      );
  const commands = product ? {} : pkg.scripts;
  const references = new Map();
  for (const node of nodes(program)) {
    checkInvocationNode(node, file, commands);
    const location = at + ':' + node.loc.start.line;
    const callee =
      node.callee?.type === 'Import'
        ? 'import'
        : (node.callee?.name ?? node.callee?.property?.name);
    const fileAccess = [
      'URL',
      'readFileSync',
      'readFile',
      'readdirSync',
      'readdir',
    ].includes(callee);
    const resolver =
      callee === 'resolve' &&
      ['MetaProperty', 'Identifier'].includes(node.callee.object?.type) &&
      (node.callee.object.name === 'require' ||
        node.callee.object.type === 'MetaProperty');
    const ref =
      node.source ??
      (fileAccess || resolver || ['import', 'require'].includes(callee)
        ? node.arguments?.[0]
        : undefined);
    const path =
      ref?.type === 'TemplateLiteral' && !ref.expressions.length
        ? ref.quasis[0].value.cooked
        : ref?.value;
    if (typeof path !== 'string') {
      if (
        !product &&
        (node.type === 'ImportExpression' ||
          callee === 'import' ||
          callee === 'require') &&
        !(test && operation(ref)?.startsWith('process.env.'))
      )
        assert.fail(location + ' requires a literal import path');
      continue;
    }
    const error = location + ' references ' + path;
    const decoded = fileAccess ? path : decodeURIComponent(path);
    assert(
      !decoded.split('/').includes('helpers'),
      error + ' instead of utils',
    );
    if (fileAccess) {
      // Literal filesystem paths start at the working directory. Only a URL
      // relative to the module gets the extra depth of the source directory.
      const base =
        callee === 'URL' && path.startsWith('.') ? dirname(file) : '.';
      const parts = join(base, path).split('/');
      assert(
        parts[0] !== '..' &&
          !(callee === 'URL' && isProgram(parts.join('/'))) &&
          (!product || parts[0] !== 'scripts') &&
          (test || parts[0] !== 'tests') &&
          !parts.includes('node_modules') &&
          !parts.slice(0, -1).includes('packages') &&
          !(parts.length > 1 && parts.at(-1) === 'package.json'),
        error,
      );
      continue;
    }
    if (path.startsWith('.')) {
      const local = join(dirname(file), decoded);
      assert(
        !local.startsWith('../') && !local.includes('node_modules/'),
        error,
      );
      assert(
        files.has(local) &&
          !isProgram(local) &&
          (test ||
            local.startsWith('src/') ||
            (!product && local.startsWith('scripts/'))),
        error,
      );
      if (
        local.startsWith('scripts/utils/') &&
        node.type === 'ImportDeclaration'
      )
        assert(
          node.specifiers.length &&
            node.specifiers.every((item) => item.type === 'ImportSpecifier'),
          error + ' without named imports',
        );
      references.set(path, pkg.name + '/' + local);
      continue;
    }
    if (isBuiltin(path)) {
      assert(test || !path.startsWith('node:test'), error);
      continue;
    }
    const name = path
      .split('/')
      .slice(0, path.startsWith('@') ? 2 : 1)
      .join('/');
    assert(
      Object.hasOwn(pkg.devDependencies ?? {}, name),
      error + ' without a dependency',
    );
  }
  const utility =
    file.startsWith('scripts/utils/') ||
    file.startsWith('src/utils/') ||
    file === 'src/default-conventions/index.mjs' ||
    (test &&
      (file.includes('/utils/') ||
        program.body.some((node) => node.type.startsWith('Export'))));
  return {
    at,
    program,
    references,
    utility: utility && !file.endsWith('.test.mjs'),
  };
}

function indexBindings(module, modules) {
  const { program, references } = module;
  const locals = new Map();
  const named = new Map();
  const dependencies = new Set();
  for (const statement of program.body) {
    const source = statement.source?.value;
    const from = modules.get(references.get(source));
    if (from) dependencies.add(from);
    const exported = statement.type === 'ExportNamedDeclaration';
    const declaration = statement.declaration ?? statement;
    function declare(id, value, mutable = false) {
      // Treat destructured names like property aliases. A rest binding
      // creates its own array or object even when every field is primitive.
      if (id.type === 'ObjectPattern' || id.type === 'ArrayPattern') {
        for (const [index, part] of (id.properties ?? id.elements).entries()) {
          if (!part) continue;
          if (part.type === 'RestElement')
            declare(part.argument, part, mutable);
          else
            declare(
              part.value ?? part,
              {
                type: 'MemberExpression',
                object: value,
                property: part.key ?? { value: index },
                computed: part.computed ?? true,
              },
              mutable,
            );
        }
        return;
      }
      if (id.type === 'AssignmentPattern')
        return declare(id.left, value, mutable);
      const binding = { module, node: id, value, mutable };
      locals.set(id.name, binding);
      if (exported) named.set(id.name, binding);
    }
    if (declaration.id) declare(declaration.id, declaration);
    for (const { id, init } of declaration.declarations ?? [])
      declare(id, init, declaration.kind !== 'const');
    if (statement.type === 'ExportDefaultDeclaration')
      named.set('default', { module, node: statement, value: declaration });
    if (statement.type === 'ExportAllDeclaration')
      named.set('*', { module, node: statement });
    for (const spec of statement.specifiers ?? []) {
      const id = exported ? spec.exported : spec.local;
      const value = exported ? spec.local : spec.imported;
      const name =
        value?.name ??
        value?.value ??
        (spec.type === 'ImportDefaultSpecifier' ? 'default' : '*');
      const binding = { module, node: spec, source, from, name, value };
      (exported ? named : locals).set(id.name ?? id.value, binding);
    }
  }
  Object.assign(module, { locals, named, dependencies });
}

// Follow bindings, not entire source modules. Circular imports may still
// resolve to ordinary declarations, even when several aliases are involved.
function resolve(binding, seen = new Set()) {
  const { module, value, source, from, name } = binding;
  const key = binding.node ?? value;
  if (seen.has(key) || binding.mutable) return binding;
  seen.add(key);
  let target;
  if (source) target = from?.named.get(name);
  else if (value?.type === 'Identifier') target = module.locals.get(value.name);
  else if (
    value?.type === 'MemberExpression' ||
    value?.type === 'OptionalMemberExpression'
  ) {
    const owner = resolve({ module, value: value.object }, seen);
    const property = value.computed
      ? value.property.value
      : (value.property.name ?? value.property.value);
    if (owner.source && ['default', '*'].includes(owner.name)) {
      return owner.from?.named.has(property)
        ? resolve(owner.from.named.get(property), seen)
        : { ...binding, source: owner.source, name: property };
    }
    const member =
      owner.value?.type === 'ArrayExpression' && Number.isInteger(property)
        ? owner.value.elements[property]
        : owner.value?.properties?.find(
            (part) =>
              !part.computed &&
              (part.key?.name ?? part.key?.value) === property,
          )?.value;
    if (member) target = { module: owner.module, value: member };
  }
  return target ? resolve(target, seen) : binding;
}

function operation(node) {
  if (!node?.property) return node?.name;
  const key = node.computed ? node.property.value : node.property.name;
  return [operation(node.object), key].filter(Boolean).join('.');
}

function returnedValue(fn) {
  if (!fn?.type.includes('Function')) return;
  if (fn.body.type !== 'BlockStatement') return fn.body;
  const [first, next] = fn.body.body;
  if (!next && first?.type === 'ReturnStatement') return first.argument;
}

function instance(binding, seen = new Set()) {
  const { module, value, name } = resolve(binding);
  if (name === '*') return true;
  if (!value || seen.has(value)) return false;
  seen.add(value);
  if (
    [
      'ObjectExpression',
      'ArrayExpression',
      'RestElement',
      'RegExpLiteral',
      'NewExpression',
      'ImportExpression',
    ].includes(value.type)
  )
    return true;
  if (value.type === 'ConditionalExpression')
    return [value.consequent, value.alternate].some((branch) =>
      instance({ module, value: branch }, seen),
    );
  if (value.type !== 'CallExpression') return false;
  const called = resolve({ module, value: value.callee });
  const fn = called.value;
  if (fn?.async || fn?.generator) return true;
  const result = returnedValue(fn);
  if (result) return instance({ module: called.module, value: result }, seen);
  const call = operation(fn);
  if (call === 'Object.freeze') {
    // Freezing a primitive returns that primitive. Keep unknown values guarded.
    const argument = resolve({ module, value: value.arguments[0] }).value;
    return ![
      'StringLiteral',
      'NumericLiteral',
      'BooleanLiteral',
      'BigIntLiteral',
      'NullLiteral',
      'TemplateLiteral',
    ].includes(argument?.type);
  }
  if (
    fn?.type === 'MemberExpression' &&
    (fn.computed ? fn.property.value : fn.property.name) === 'map'
  ) {
    const receiver = resolve({ module: called.module, value: fn.object });
    if (receiver.value?.type === 'ArrayExpression') return true;
  }
  return (
    [
      'Object',
      'Object.create',
      'Object.seal',
      'Object.preventExtensions',
      'Object.assign',
      'Object.keys',
      'Object.entries',
      'Object.values',
      'Object.fromEntries',
      'Array',
      'Array.from',
      'Array.of',
      'RegExp',
      'JSON.parse',
      'structuredClone',
      'Buffer.from',
      'Buffer.alloc',
      'Buffer.allocUnsafe',
    ].includes(call) || call?.startsWith('Promise.')
  );
}

function checkExports(module) {
  for (const [name, binding] of module.named) {
    const at =
      module.at + ':' + binding.node.loc.start.line + ' exports ' + name;
    assert(
      name !== 'default' && name !== '*',
      at + ' instead of explicit named exports',
    );
    const target = resolve(binding);
    assert(!target.mutable, at + ' through a mutable binding');
    const result = returnedValue(target.value);
    const getter =
      result?.type === 'Identifier' &&
      !target.value.params.length &&
      instance({ module: target.module, value: result });
    assert(!getter && !instance(target), at + ' as a shared instance');
  }
}

function checkEvaluation(module, root, seen) {
  if (seen.has(root)) return;
  seen.add(root);
  for (const node of nodes(root, true)) {
    const at = module.at + ':' + node.loc.start.line + ' during import: ';
    if (node.type === 'ImportDeclaration' && !node.specifiers.length)
      assert.fail(at + 'side-effect import ' + node.source.value);
    if (node.type === 'ImportExpression') assert.fail(at + 'dynamic import');
    if (
      node.type === 'AssignmentExpression' ||
      node.type === 'UpdateExpression' ||
      node.operator === 'delete'
    ) {
      const key = operation(node.left ?? node.argument);
      if (/^(?:globalThis|process|console)\./u.test(key)) assert.fail(at + key);
    }
    if (!node.callee) continue;
    const target = resolve({ module, value: node.callee });
    const call = target.source ? target.name : operation(target.value);
    const builtin = target.source?.replace(/^node:/u, '').split('/')[0];
    if (
      [
        'fs',
        'child_process',
        'http',
        'https',
        'net',
        'dns',
        'tls',
        'dgram',
        'worker_threads',
        'timers',
        'console',
        'process',
      ].includes(builtin) ||
      [
        'fetch',
        'setTimeout',
        'setInterval',
        'setImmediate',
        'queueMicrotask',
        'addEventListener',
        'WebSocket',
        'Worker',
      ].includes(call?.replace(/^globalThis\./u, '')) ||
      /^(?:console|process|fs|http|https|child|child_process|net)\./u.test(
        call,
      ) ||
      /^(?:readFile|readdir|writeFile|appendFile|spawn|exec|execFile)(?:Sync)?$/u.test(
        call,
      )
    )
      assert.fail(at + call);
    if (target.value?.type.includes('Function')) {
      for (const param of target.value.params)
        checkEvaluation(target.module, param, seen);
      checkEvaluation(target.module, target.value.body, seen);
    }
  }
}

export function checkSkillTests(files, names) {
  const suites = new Set();
  for (const file of files) {
    const match = /^tests\/src\/skills\/([^/]+)\/.+\.test\.mjs$/u.exec(file);
    if (match) suites.add(match[1]);
  }
  for (const name of names) {
    assert(suites.has(name), 'Missing test suite for ' + name);
  }
}

export function checkModules(pkg, files, read) {
  const modules = new Map();
  for (const file of files) {
    assert(
      !file.split('/').includes('helpers'),
      pkg.name + '/' + file + ' belongs in utils',
    );
    if (
      !file.endsWith('.mjs') &&
      file !== 'install' &&
      !file.startsWith('.githooks/')
    )
      continue;
    const module = checkModule(file, read(file), pkg, files);
    modules.set(module.at, module);
  }
  for (const module of modules.values()) indexBindings(module, modules);
  const seen = new Set();
  function evaluate(module) {
    if (seen.has(module.program)) return;
    checkEvaluation(module, module.program, seen);
    for (const dependency of module.dependencies) evaluate(dependency);
  }
  for (const module of modules.values()) {
    if (!module.utility) continue;
    checkExports(module);
    evaluate(module);
  }
}
