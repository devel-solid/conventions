import { execFileSync } from 'node:child_process';

export function childEnv() {
  // Never carry a dependency verification override into a checkout command.
  const env = { ...process.env };
  delete env.PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN;
  delete env.pnpm_config_verify_deps_before_run;
  return env;
}

export function run(file, args, stdio = 'inherit') {
  return execFileSync(file, args, { stdio, env: childEnv(), encoding: 'utf8' });
}

export function reportFailure(error) {
  if (!error.status) throw error;
  console.error(error.message);
  process.exitCode = error.status;
}
