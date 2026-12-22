import { execFileSync } from 'node:child_process';

export function run(file, args) {
  // A bootstrap or pre-push exemption must end before invoking the shared gate.
  const env = { ...process.env };
  delete env.PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN;
  delete env.pnpm_config_verify_deps_before_run;
  execFileSync(file, args, { stdio: 'inherit', env });
}
