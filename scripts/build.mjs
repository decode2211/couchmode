// Runs the three Vite passes in order. The popup pass goes first because it
// empties dist/.
import { build } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';

// --e2e builds to dist-e2e/ with one extra host permission for the local test
// server. Playwright cannot click the toolbar icon, so it cannot grant activeTab.
const e2e = process.argv.includes('--e2e');
const out = e2e ? 'dist-e2e' : 'dist';
process.env.COUCHMODE_OUT = out;

for (const target of ['popup', 'content', 'background']) {
  process.env.COUCHMODE_TARGET = target;
  console.log(`\n> building ${target}`);
  await build({ configFile: 'vite.config.ts', logLevel: 'warn' });
}
if (e2e) {
  const path = `${out}/manifest.json`;
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  manifest.host_permissions = ['http://127.0.0.1/*'];
  writeFileSync(path, JSON.stringify(manifest, null, 2));
}
console.log(`\nBuilt extension in ${out}/`);
