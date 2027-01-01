// smoke.spec.ts — is the test stack itself up and set up the way the other tests assume?
// Why: when this fails, the problem is the stack, not the application, and the other tests
// would fail for confusing reasons (phase-1.md §6.6).
// How it connects: runs in Chromium and Firefox against the servers playwright.config.ts
// starts; the API and log checks map to risks R26 (storage path), R27 and R29 (the address and
// the settings come from the stack, not from a .env), and the build check to the name and logo
// settings stack/build-sites.mjs gives (phase-2.md §6.5).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { LARAVEL_STORAGE_DIR, ORIGINS, STACK_DIR } from '../stack/settings.mjs';
import { logLinesWith } from './support/logs.js';

const validReport = new URL(
  '../../libs/shared/contract/fixtures/valid/client-error-report/admin.json',
  import.meta.url,
);

test('the built admin loads under /admin/ with its title', async ({ page }) => {
  await page.goto(`${ORIGINS.adminOk}/admin/`);
  await expect(page).toHaveTitle('ChapelCore Admin');
});

test("the builds hold the church's name, and only the site built for it links its icons", async ({
  request,
}) => {
  // The settings the apps bake into the page (stack/build-sites.mjs sets them).
  const name = 'siteName:"Libby Church of the Nazarene"';
  expect(await (await request.get(`${ORIGINS.adminOk}/admin/`)).text()).toContain(name);
  const site = await (await request.get(`${ORIGINS.webLogo}/`)).text();
  expect(site).toContain(name);
  expect(site).toContain('href="/favicon.svg"');
  const plain = await (await request.get(`${ORIGINS.web}/`)).text();
  expect(plain).not.toContain('href="/favicon.svg"');
});

test('the API answers /health with no prefix, and everything is ok', async ({ request }) => {
  // A CHAPELCORE_API_PREFIX leaking in from a developer's .env would make this a 404 (R29).
  const response = await request.get(`${ORIGINS.api}/health`);
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { data: { status: string } };
  expect(body.data.status).toBe('ok');
});

test('the API writes its log under e2e/.stack/storage, not in the Laravel app', async ({
  request,
}) => {
  // A report is the one request that always logs, so it gives a reference code to look for.
  const report: unknown = JSON.parse(await readFile(validReport, 'utf8'));
  const response = await request.post(`${ORIGINS.api}/diagnostics/client-errors`, {
    data: report,
  });
  expect(response.status()).toBe(202);
  const reference = response.headers()['x-request-id'];
  expect(reference).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  const stackLogs = join(STACK_DIR, 'storage', 'logs');
  await expect.poll(() => logLinesWith(stackLogs, String(reference))).toHaveLength(1);
  expect(await logLinesWith(join(LARAVEL_STORAGE_DIR, 'logs'), String(reference))).toEqual([]);
});
