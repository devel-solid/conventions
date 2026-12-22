// pnpm may itself use Node. Install fakes only inside the package script.
if (process.argv[1]?.endsWith('/scripts/run.mjs')) {
  process.env.PATH = process.cwd() + '/tools';
  globalThis.fetch = () => {
    throw new Error('Unexpected network request');
  };
  if (process.env.MOCK) await import(process.env.MOCK);
}
