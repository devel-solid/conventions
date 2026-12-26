// pnpm may itself use Node. Install fakes only inside the command under test.
const root = process.env.INIT_CWD;
if (
  root &&
  process.argv[1]?.startsWith(root + '/') &&
  !process.argv[1].startsWith(root + '/bin/')
) {
  process.env.PATH = root + '/mock-bin';
  globalThis.fetch = () => {
    throw new Error('Unexpected network request');
  };
  if (process.env.MOCK) await import(process.env.MOCK);
}
