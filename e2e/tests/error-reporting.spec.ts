// error-reporting.spec.ts — an unexpected error in the admin reaches the API's log.
// Why: closes risk R19 (a browser may refuse a keepalive request that needs a CORS
// preflight). The component tests use a fake API; this proves the built admin, in real
// Chromium and Firefox, sends the report across origins and the real API logs it.
// How it connects: the admin on 127.0.0.1:3101 posts to the API on 127.0.0.1:8100, a
// different origin, so the browser sends an OPTIONS preflight first. The API's log under
// e2e/.stack/storage/logs/ must hold the reference code the page showed. Each run sends four
// reports here (two tests, two browsers) and the smoke test sends two more: 6 of the 10 a
// minute the API allows (R31).
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { APIS, ORIGINS, STACK_DIR } from '../stack/settings.mjs';
import { requestsInAccessLog } from './support/access-log.js';
import { logLinesWith } from './support/logs.js';

const REPORT_PATH = '/diagnostics/client-errors';

test('"Test error reporting" shows a reference code that is in the API log', async ({ page }) => {
  await page.goto(`${ORIGINS.adminOk}/admin/`);
  await expect(page.getByRole('status')).toContainText('All systems OK');

  const reportRequest = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url() === `${ORIGINS.api}${REPORT_PATH}`,
  );
  await page.getByRole('button', { name: 'Test error reporting' }).click();

  // The notice: "Something went wrong. Reference: XXXX-XXXX".
  const notice = page.getByRole('alert');
  await expect(notice).toContainText(/^Something went wrong\. Reference: [A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const reference = /Reference: ([A-Z0-9]{4}-[A-Z0-9]{4})/.exec(
    (await notice.textContent()) ?? '',
  )?.[1];
  expect(reference).toBeDefined();

  // The report crossed origins as JSON.
  const request = await reportRequest;
  // allHeaders() includes the headers the browser adds itself (Origin); headers() may not.
  const headers = await request.allHeaders();
  expect(headers['origin']).toBe(ORIGINS.adminOk);
  expect(headers['content-type']).toContain('application/json');

  // The API's own log holds the code once, for the admin, with the test error's message.
  const logs = join(STACK_DIR, 'storage', 'logs');
  await expect.poll(() => logLinesWith(logs, String(reference))).toHaveLength(1);
  const [line = ''] = await logLinesWith(logs, String(reference));
  const entry = JSON.parse(line) as {
    requestId: string;
    message: string;
    context: { app: string };
  };
  expect(entry.requestId).toBe(reference);
  expect(entry.message).toBe('Error: Test error 1');
  expect(entry.context.app).toBe('admin');
});

test('the browser sent a preflight (OPTIONS) before the report (POST), as R19 feared', async ({
  page,
}) => {
  const before = (await requestsInAccessLog(APIS.ok.log)).length;

  await page.goto(`${ORIGINS.adminOk}/admin/`);
  await expect(page.getByRole('status')).toContainText('All systems OK');
  await page.getByRole('button', { name: 'Test error reporting' }).click();
  await expect(page.getByRole('alert')).toContainText('Reference:');

  // Only this test's requests, in order: the admin also asks GET /health, which is a simple
  // request with no preflight.
  const ours = (await requestsInAccessLog(APIS.ok.log)).slice(before);
  const preflight = ours.indexOf(`OPTIONS ${REPORT_PATH}`);
  // lastIndexOf: smoke.spec.ts may post its own report from the other worker before our OPTIONS.
  const report = ours.lastIndexOf(`POST ${REPORT_PATH}`);
  expect(preflight).toBeGreaterThanOrEqual(0);
  expect(report).toBeGreaterThan(preflight);
});
