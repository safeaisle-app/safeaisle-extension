import { defineConfig } from '@playwright/test';

// End-to-end tests: the real extension in headless Chromium, on saved store pages, with fake recalls.
// See e2e/global-setup.ts. Run with `npm run e2e`.
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 30_000,
  expect: { timeout: 8_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  outputDir: 'test-results',
});
