// admin-db-down.spec.ts — the admin's status page when the API's database is unreachable.
// Why: "down" is the case the page exists for, and only a real API with a real closed
// database port can produce it honestly (phase-1.md §6.6, 1.8 E3). The API answers 503 with a
// full health report, which the admin must show as a problem, not as "can't reach the API".
// How it connects: runs in Chromium and Firefox against the admin built for the API on
// 127.0.0.1:8101 (served at :3102/admin/), whose database port nothing listens on.
import { expect, test } from '@playwright/test';
import { ORIGINS } from '../stack/settings.mjs';

test('reports the problem in the status region and marks the database down', async ({ page }) => {
  await page.goto(`${ORIGINS.adminDbDown}/admin/`);

  // The one live region: the summary is announced to screen readers from here.
  await expect(page.getByRole('status')).toContainText('The API reports a problem');

  const checks = page.getByRole('listitem');
  await expect(checks).toHaveCount(3);
  await expect(checks.nth(0)).toContainText('database: Down');
  // The other checks don't depend on the database.
  await expect(checks.nth(1)).toContainText('scheduler: OK');
  await expect(checks.nth(2)).toContainText('storage: OK');

  await expect(page.getByText("Can't reach the API")).toHaveCount(0);
  await expect(page.getByText(`API address: ${ORIGINS.apiDbDown}`)).toBeVisible();
});
