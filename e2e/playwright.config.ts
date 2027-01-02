// playwright.config.ts — how the end-to-end tests run: which browsers, which servers.
// Why: the tests drive real browsers against the real admin, site and API (phase-1.md §6.6).
// How it connects: `pnpm e2e` runs `playwright test` after build-sites.mjs and
// prepare-api.mjs. The `webServer` list starts the two APIs (php -S, no Node in between, so
// stopping leaves no orphan) and the four static servers; the browsers are Chromium and
// Firefox (E5). `globalSetup` keeps the scheduler heartbeat fresh, as cron does on a server.
import { defineConfig, devices } from '@playwright/test';
import { APIS, PORTS, SITES_DIR, LARAVEL_PUBLIC_DIR, apiCommand } from './stack/settings.mjs';

/** The test that reads the shared access log: it runs alone (see the last two projects). */
const PREFLIGHT = /preflight\.spec\.ts$/;
/** The screenshot comparisons: their pictures are Chromium's (phase-2.md §6.7). */
const VISUAL = /visual\.spec\.ts$/;

/** A static server for one built site: PHP's built-in server, which serves index.html. */
function staticServer(port: number, folder: string) {
  return {
    command: `exec php -S 127.0.0.1:${String(port)} -t "${SITES_DIR}${folder}"`,
    port,
    reuseExistingServer: false,
    stdout: 'ignore' as const,
    stderr: 'ignore' as const,
  };
}

/**
 * An API, started in Laravel's public folder with every setting explicit. Ready is "the port
 * accepts connections", not a URL: the "down" API answers /health with 503, which Playwright
 * wouldn't count as ready (R28).
 */
function apiServer(api: (typeof APIS)[keyof typeof APIS]) {
  return {
    command: apiCommand(api),
    cwd: LARAVEL_PUBLIC_DIR,
    env: api.env,
    port: api.port,
    reuseExistingServer: false,
  };
}

export default defineConfig({
  testDir: 'tests',
  globalSetup: './stack/global-setup.ts',
  fullyParallel: false,
  workers: 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { trace: 'retain-on-failure' },
  // How much a screenshot may differ from the approved one (tests/visual.spec.ts). `threshold`
  // is how far a pixel's color may move before it counts: Playwright's own 0.2 lets a change of
  // one palette step pass, and 0.02 catches it while ignoring a few levels of rendering noise.
  // `maxDiffPixels` is how many pixels may count. It is low on purpose: hiding the status page's
  // marks changes only about 40.
  expect: {
    toHaveScreenshot: { threshold: 0.02, maxDiffPixels: 10, animations: 'disabled' },
  },
  webServer: [
    apiServer(APIS.ok),
    apiServer(APIS.dbDown),
    staticServer(PORTS.adminOk, 'admin-ok'),
    staticServer(PORTS.adminDbDown, 'admin-db-down'),
    staticServer(PORTS.web, 'web'),
    staticServer(PORTS.webLogo, 'web-logo'),
  ],
  projects: [
    { name: 'chromium', testIgnore: PREFLIGHT, use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', testIgnore: [PREFLIGHT, VISUAL], use: { ...devices['Desktop Firefox'] } },
    // Alone, after everything else and one browser at a time, so the access log that every test
    // shares holds only the requests of the test that reads it.
    {
      name: 'chromium-preflight',
      testMatch: PREFLIGHT,
      dependencies: ['chromium', 'firefox'],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox-preflight',
      testMatch: PREFLIGHT,
      dependencies: ['chromium-preflight'],
      use: { ...devices['Desktop Firefox'] },
    },
  ],
});
