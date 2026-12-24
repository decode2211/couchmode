// Runs the three Vite passes in order. The popup pass goes first because it
// empties dist/.
import { build } from 'vite';

for (const target of ['popup', 'content', 'background']) {
  process.env.COUCHMODE_TARGET = target;
  console.log(`\n> building ${target}`);
  await build({ configFile: 'vite.config.ts', logLevel: 'warn' });
}
console.log('\nBuilt extension in dist/');
