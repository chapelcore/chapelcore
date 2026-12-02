// playwright.config.ts — how the end-to-end tests run: which browsers, which servers.
// Why: the tests drive real browsers against the real admin, site and API (phase-1.md §6.6).
// How it connects: `pnpm e2e` runs `playwright test` after build-sites.mjs and
// prepare-api.mjs. Checkpoint 1's plumbing adds the `webServer` list that starts the APIs and
// the static servers; the browsers are Chromium and Firefox (E5).
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: false,
  workers: 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
