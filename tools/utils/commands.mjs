import { Command } from 'commander';

function lazy(load) {
  return async function () {
    const { run } = await load();
    const args = this.processedArgs;
    if (this.options.length) return run(...args, this.opts());
    return run(...args);
  };
}

export function createProgram() {
  const program = new Command('pnpm tools')
    .helpCommand(false)
    .helpOption('--help')
    .showHelpAfterError()
    .exitOverride();

  const ci = program
    .command('ci')
    .description('Validate and publish workflow artifacts');
  ci.command('inspect')
    .description('Pack and inspect the pull request build')
    .action(lazy(() => import('../ci/inspect.mjs')));
  ci.command('plan')
    .description('Identify the validated artifact for a merge')
    .action(lazy(() => import('../ci/plan.mjs')));
  ci.command('prepare')
    .description('Verify release evidence and prepare the upload')
    .action(lazy(() => import('../ci/prepare.mjs')));
  ci.command('upload')
    .description('Publish the approved archive to npm')
    .action(lazy(() => import('../ci/upload.mjs')));
  ci.command('verify')
    .description('Verify the published archive and remote tag')
    .option(
      '--registry-only',
      'Recheck npm outside CI without verifying the tag',
    )
    .action(lazy(() => import('../ci/verify.mjs')));
  ci.command('version')
    .description('Validate the pull request version')
    .action(lazy(() => import('../ci/version.mjs')));

  const publish = program
    .command('publish')
    .description('Prepare and verify releases');
  publish
    .command('check-merge <pr> <base> <head> <version>')
    .description('Wait for required checks and verify merge readiness')
    .action(lazy(() => import('../publish/check-merge.mjs')));
  publish
    .command('cleanup <branch> <pr> <base> <head> <version>')
    .description('Verify publication and clean up the release branch')
    .action(lazy(() => import('../publish/cleanup.mjs')));
  publish
    .command('prepare <base> <version>')
    .description('Refresh and check the checkout for the target version')
    .action(lazy(() => import('../publish/prepare.mjs')));
  publish
    .command('start')
    .description('Check release prerequisites and discover pending work')
    .action(lazy(() => import('../publish/start.mjs')));
  publish
    .command('verify <pr> <base> <head> <version>')
    .description('Verify publication of the merged pull request')
    .action(lazy(() => import('../publish/verify.mjs')));
  publish
    .command('versions <base> [version]')
    .description('Preview release versions or verify a committed target')
    .option('--head <sha>', 'Verify the specified version at this revision')
    .hook('preAction', (command) => {
      if (command.opts().head !== undefined && !command.processedArgs[1])
        command.error('error: --head requires a target version');
    })
    .action(lazy(() => import('../publish/versions.mjs')));

  const repository = program
    .command('repository')
    .description('Maintain the checkout');
  repository
    .command('build')
    .description('Build the CLI and bundled resources')
    .action(lazy(() => import('../repository/build.mjs')));
  repository
    .command('check')
    .description('Run tests and verify the checkout without writing files')
    .action(lazy(() => import('../repository/check.mjs')));
  repository
    .command('dogfood')
    .description('Build the CLI and refresh local resources')
    .action(lazy(() => import('../repository/dogfood.mjs')));
  repository
    .command('format')
    .description('Format project files in place')
    .option('--check', 'Check formatting without writing files')
    .action(lazy(() => import('../repository/format.mjs')));
  repository
    .command('inspect <archive>')
    .description('Validate a packaged CLI archive and print JSON')
    .action(lazy(() => import('../repository/inspect.mjs')));
  repository
    .command('test')
    .description('Run all tests from source')
    .action(lazy(() => import('../repository/test.mjs')));
  for (const group of program.commands) {
    group.helpCommand(false);
    for (const command of group.commands) {
      for (const option of command.options) {
        option.argParser((value, previous) => {
          if (previous !== undefined)
            command.error(`error: supply ${option.long} only once`);
          return value ?? true;
        });
      }
    }
  }
  return program;
}
