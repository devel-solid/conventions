#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { name, version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);
const inventory =
  typeof __CONVENTIONS_INVENTORY__ === 'undefined'
    ? null
    : JSON.parse(__CONVENTIONS_INVENTORY__);

export function helpText(
  packageVersion = version,
  defaults = inventory?.defaults ?? [],
) {
  const locations = defaults.length
    ? defaults.map(({ path }) => 'conventions/' + path).join(', ')
    : 'conventions/rules/';
  return `conventions ${packageVersion} — install and check project conventions

Usage:
  pnpm exec conventions install [--repo-root <directory>] [--dry-run] [--json]
  pnpm exec conventions doctor [--repo-root <directory>] [--fix [--dry-run]] [--json]
  pnpm exec conventions --help
  pnpm exec conventions --version

install replaces managed skill trees, including local edits. Never edit these
skills by hand or use skills.sh for them. On first use, install adds any missing
defaults at ${locations}.
Every install synchronizes AGENTS.md when safe and reports project health.

doctor checks project health without writes. Use doctor --fix to repair skills,
restore missing defaults from this package and synchronize AGENTS.md when safe.
Both commands preserve existing conventions, handwritten or foreign AGENTS.md,
unrelated skills, skills-lock.json and Git state. --dry-run previews without writes.

Rules live at conventions/rules/<topic>/<unique-name>.md. Use one topic level.
The title determines the filename, which must be unique across all topics.
Use conventions-write to create or edit conventions and conventions-optimize to
audit and reorganize rules. Each skill validates locally and synchronizes
AGENTS.md once after authorized edits unless you exclude synchronization.
Never edit the generated index by hand.
After partial failure fix the cause and repeat the same operation.

doctor exits 0 when healthy, 1 for warnings and 2 for invalid project inputs.
install exits 0 on success even with health findings. Both commands exit 2 for
usage errors or blocking conflicts and 3 for operational failures.
`;
}

export function parseArguments(args, cwd = process.cwd()) {
  const { values, positionals, tokens } = parseArgs({
    args,
    strict: true,
    allowPositionals: true,
    tokens: true,
    options: {
      'repo-root': { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean' },
      version: { type: 'boolean' },
      fix: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
    },
  });
  const seen = new Set();
  for (const token of tokens) {
    if (token.kind !== 'option') continue;
    if (seen.has(token.name))
      throw new Error(`Repeated option: --${token.name}.`);
    seen.add(token.name);
  }
  const json = values.json === true;
  if (values.version) {
    if (positionals.length || seen.size !== 1)
      throw new Error('Use --version by itself.');
    return { action: 'version', json: false };
  }
  if (positionals.length > 1)
    throw new Error('Choose either install or doctor.');
  const command = positionals[0];
  if (command && command !== 'install' && command !== 'doctor')
    throw new Error(
      `Unknown command: ${command}. Use pnpm exec conventions --help.`,
    );
  if (!command && !values.help)
    throw new Error(
      'Choose install or doctor. Use pnpm exec conventions --help.',
    );
  if (values.fix && command !== 'doctor')
    throw new Error('--fix requires pnpm exec conventions doctor.');
  if (values['dry-run'] && command !== 'install' && !values.fix)
    throw new Error(
      '--dry-run requires pnpm exec conventions install or pnpm exec conventions doctor --fix.',
    );
  if (values['repo-root'] !== undefined && !values['repo-root'].trim())
    throw new Error('Provide a nonempty value for --repo-root.');
  if (values.help) return { action: 'help', json };
  return {
    action: 'execute',
    command,
    json,
    options: {
      repoRoot: resolve(cwd, values['repo-root'] ?? '.'),
      ...(values.fix ? { fix: true } : {}),
      ...(values['dry-run'] ? { dryRun: true } : {}),
    },
  };
}

function describeFinding({ severity, code, path, message }) {
  return `${severity ? severity + ' ' : ''}${code}: ${path ? path + ': ' : ''}${message}`;
}

function describeResult(result, preview) {
  const lines = result.changes.map(
    (change) => `${change.status} ${change.action}: ${change.path}`,
  );
  if (preview) lines.unshift('Preview only. No files written.');
  if (result.health) {
    const label = result.health.projected
      ? 'Projected health'
      : 'Project health';
    const status = ['healthy', 'warnings', 'errors', 'check failed'];
    lines.push(`${label}: ${status[result.health.exitCode]}.`);
  }
  const diagnostics = result.diagnostics.map(describeFinding);
  if (result.initialDiagnostics?.length) {
    if (diagnostics.length) diagnostics.unshift('Remaining findings');
    diagnostics.unshift(
      'Current findings',
      ...result.initialDiagnostics.map(describeFinding),
    );
  }
  return {
    stdout: lines.length ? lines.join('\n') + '\n' : '',
    stderr: diagnostics.length ? diagnostics.join('\n') + '\n' : '',
  };
}

function failure(command, code, message, json, exitCode) {
  const result = {
    schemaVersion: 1,
    command,
    ok: false,
    changes: [],
    diagnostics: [{ severity: 'error', code, message }],
  };
  return json
    ? { exitCode, stdout: JSON.stringify(result) + '\n', stderr: '' }
    : {
        exitCode,
        stdout: '',
        stderr: describeFinding(result.diagnostics[0]) + '\n',
      };
}

export async function runCli(args, dependencies = {}) {
  let parsed;
  try {
    parsed = parseArguments(args, dependencies.cwd);
  } catch (error) {
    return failure(
      args.find(
        (arg, index) =>
          args[index - 1] !== '--repo-root' &&
          (arg === 'install' || arg === 'doctor'),
      ) ?? 'unknown',
      'USAGE',
      error instanceof Error ? error.message : 'Invalid arguments.',
      args.includes('--json'),
      2,
    );
  }
  if (parsed.action !== 'execute') {
    const text =
      parsed.action === 'version'
        ? (dependencies.version ?? version) + '\n'
        : helpText(dependencies.version, dependencies.defaults);
    return {
      exitCode: 0,
      stdout: parsed.json
        ? JSON.stringify({
            schemaVersion: 1,
            command: parsed.action,
            ok: true,
            changes: [],
            diagnostics: [],
            text,
          }) + '\n'
        : text,
      stderr: '',
    };
  }
  try {
    const run = dependencies.dispatch ?? dispatch;
    const { exitCode, result } = await run(parsed.command, parsed.options);
    return parsed.json
      ? { exitCode, stdout: JSON.stringify(result) + '\n', stderr: '' }
      : {
          exitCode,
          ...describeResult(result, parsed.options.dryRun === true),
        };
  } catch (error) {
    return failure(
      parsed.command,
      'OPERATION_FAILED',
      error instanceof Error ? error.message : 'Operation failed.',
      parsed.json,
      3,
    );
  }
}

async function dispatch(command, options) {
  const run =
    command === 'install'
      ? (await import('./commands/install.mjs')).install
      : (await import('./commands/doctor.mjs')).doctor;
  // The source CLI assembles inputs on demand. The bundle includes the inventory
  // and reads only its own assets, so no development import reaches the client.
  if (typeof __CONVENTIONS_INVENTORY__ === 'undefined') {
    const { assembleResources } = await import('./utils/assembly.mjs');
    return run(options, {
      resources: await assembleResources({ name, version }),
    });
  }
  const { loadResources } = await import('./utils/resources.mjs');
  return run(options, {
    get resources() {
      return loadResources(inventory);
    },
  });
}

function isEntryPoint() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  const response = await runCli(process.argv.slice(2));
  process.stdout.write(response.stdout);
  process.stderr.write(response.stderr);
  process.exitCode = response.exitCode;
}
