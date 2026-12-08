// preflight.spec.ts — the browser sends a CORS preflight before the error report (risk R19).
// Why: Playwright doesn't show an OPTIONS preflight as a request, so the API's own access log
// is the only evidence. Every test shares that log, so this file runs alone: playwright.config.ts
// starts its two projects only after the chromium and firefox projects have finished, and one
// after the other, so nothing else writes to the log while this test reads it.
// How it connects: the same click as error-reporting.spec.ts; reads APIS.ok.log through
// support/access-log.ts.
import { expect, test } from '@playwright/test';
import { APIS, ORIGINS } from '../stack/settings.mjs';
import { requestsInAccessLog } from './support/access-log.js';

const REPORT_PATH = '/diagnostics/client-errors';

test('the browser sent a preflight (OPTIONS) before the report (POST), as R19 feared', async ({
  page,
}) => {
  const before = (await requestsInAccessLog(APIS.ok.log)).length;

  await page.goto(`${ORIGINS.adminOk}/admin/`);
  await expect(page.getByRole('status')).toContainText('All systems OK');
  await page.getByRole('button', { name: 'Test error reporting' }).click();
  await expect(page.getByRole('alert')).toContainText('Reference:');

  // Exactly this browser's report, in order. The admin also asks GET /health, a simple request
  // with no preflight, so only the report's path is compared.
  await expect
    .poll(async () =>
      (await requestsInAccessLog(APIS.ok.log))
        .slice(before)
        .filter((request) => request.endsWith(REPORT_PATH)),
    )
    .toEqual([`OPTIONS ${REPORT_PATH}`, `POST ${REPORT_PATH}`]);
});
