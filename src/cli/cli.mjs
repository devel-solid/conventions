#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const manifest = import.meta.url.endsWith('/cli.mjs')
  ? '../../package.json'
  : '../package.json';
const { version } = JSON.parse(
  readFileSync(new URL(manifest, import.meta.url), 'utf8'),
);

export function helpText(packageVersion = version) {
  return `conventions ${packageVersion} — install and check project conventions

Usage:
  conventions install [--repo-root <directory>] [--dry-run] [--json]
  conventions doctor [--repo-root <directory>] [--fix [--dry-run]] [--json]
  conventions --help
  conventions --version

install replaces managed skill trees, including local edits. Never edit these
skills by hand or use skills.sh for them. On first use, install adds any missing
defaults under conventions/rules/conventions/ (conventions-cli.md and
conventions-usage.md).
Every install synchronizes AGENTS.md when safe and reports project health.

doctor checks project health without writes. Use doctor --fix to repair skills,
restore missing defaults from this package and synchronize AGENTS.md when safe.
Both commands preserve existing conventions, handwritten or foreign AGENTS.md,
unrelated skills, skills-lock.json and Git state. --dry-run previews without writes.

Rules live at conventions/rules/<topic>/<unique-name>.md. Use one topic level.
The title determines the filename, which must be unique across all topics.
Use conventions-write to create or edit conventions, conventions-build to validate
and synchronize AGENTS.md, and conventions-optimize to audit and reorganize rules.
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
    throw new Error(`Unknown command: ${command}. Use conventions --help.`);
  if (!command && !values.help)
    throw new Error('Choose install or doctor. Use conventions --help.');
  if (values.fix && command !== 'doctor')
    throw new Error('--fix requires conventions doctor.');
  if (values['dry-run'] && command !== 'install' && !values.fix)
    throw new Error(
      '--dry-run requires conventions install or conventions doctor --fix.',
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
        : helpText(dependencies.version);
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
    const engine = dependencies.execute ?? (await import('#engine')).execute;
    const { exitCode, result } = await engine(parsed.command, parsed.options);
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
