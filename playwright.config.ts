import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['github'], ['list']] : 'list',
  webServer: {
    command: 'node scripts/serve-test-page.mjs',
    url: 'http://127.0.0.1:4173/test-page.html',
    reuseExistingServer: !process.env['CI'],
  },
});
