// Local-only UI verification fixture. Not loaded by DSH and not packed.
// Start: node scripts/live-fake-github.mjs 43179
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { startFakeGitHub } from '../test/helpers.mjs';
import { STATE_PATH } from '../lib/github.js';

const port = Number(process.argv[2] ?? 43179);
const cleanups = [];
const github = await startFakeGitHub({ after(fn) { cleanups.push(fn); } }, { port });
const repo = 'alice/dsh-sync-courier-data';
const token = 'test-token-alice';
const now = Date.now();
const seeded = {
  schema: 1,
  revision: 2,
  updatedAt: new Date(now - 60_000).toISOString(),
  entries: [
    { name: 'dsh-example-plugin', state: 'present', version: '1.0.0', spec: 'dsh-example-plugin@1.0.0', kind: 'registry', enabled: true, seq: 1 },
    { name: 'dsh-whale-widget', state: 'removed', seq: 2 },
  ],
  devices: {
    'sample-laptop-0001': { name: 'Laptop', platform: 'win32-x64', dsh: '0.3.0-rc.4', updatedAt: new Date(now - 60_000).toISOString() },
  },
};
github.addRepo(repo, { writers: [token] });
github.seedFile(repo, STATE_PATH, `${JSON.stringify(seeded, null, 2)}\n`);
const info = {
  apiBase: github.apiBase,
  repo,
  token,
  hint: 'Connect from the installed DSH UI with auto-apply OFF. Never leave this fixture configured.',
};
const infoPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.live-fake-github.json');
writeFileSync(infoPath, JSON.stringify(info, null, 2));
process.stdout.write(`${JSON.stringify(info)}\n`);
process.on('SIGTERM', async () => {
  for (const cleanup of cleanups) await cleanup();
  process.exit(0);
});
setInterval(() => {}, 60_000);
