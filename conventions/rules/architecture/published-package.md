---
trigger:
  - Read when defining the public package identity or selecting CLI assembly dependencies.
  - Read when deciding which package and resources clients install.
reviewedHash: '5bac0004adcf7fa36d0cd320813363a76146044e5c0372d805f818b934377064'
---

# Published package

Publish the root `@devel-solid/conventions` package with the sole executable `conventions`. Map it to `src/cli.mjs` in the checkout and override the published path with `dist/cli.js` using `publishConfig.bin`. Bundle product dependencies during assembly. Keep the archive limited to the package manifest, README, license, bundled CLI and approved assets under `dist/assets/`.

For example, a parser used during assembly belongs in development dependencies. Where the CLI or an installed skill needs that parser at runtime, bundle the necessary code so the consumer can run it offline. Exclude checkout sources, installed copies, tests and repository automation.
