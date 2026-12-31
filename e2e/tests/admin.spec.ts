// admin.spec.ts — the admin's status page against the real API and a real database.
// Why: the component tests fake the API; this proves the built admin, in a real browser,
// reads the real API's answer and shows it correctly (phase-1.md §6.6, §7).
// How it connects: runs in Chromium and Firefox against the admin built for the API on
// 127.0.0.1:8100 (served at :3101/admin/); the API's health comes from the real database,
// the scheduler heartbeat that global-setup.ts keeps fresh, and the stack's storage folder.
import { expect, test } from '@playwright/test';
import { ORIGINS } from '../stack/settings.mjs';
import { readVersion } from './support/version.js';

test.describe('admin status page, API healthy', () => {
  test('says all systems are OK and lists the three checks in the API order', async ({ page }) => {
    await page.goto(`${ORIGINS.adminOk}/admin/`);

    await expect(page.getByRole('status')).toContainText('All systems OK');
    // The marks (✓) are hidden from screen readers, so each line is read as "name: status".
    const checks = page.getByRole('listitem');
    await expect(checks).toHaveCount(3);
    await expect(checks.nth(0)).toContainText('database: OK');
    await expect(checks.nth(1)).toContainText('scheduler: OK');
    await expect(checks.nth(2)).toContainText('storage: OK');
  });

  test('shows the admin and API versions, both the one in version.json', async ({ page }) => {
    const { version } = await readVersion();
    await page.goto(`${ORIGINS.adminOk}/admin/`);

    await expect(page.getByText(`Admin version ${version}`)).toBeVisible();
    await expect(page.getByText(`API version ${version}`)).toBeVisible();
    await expect(page.getByText('different versions')).toHaveCount(0);
  });

  test('shows the status at /admin/index.html too', async ({ page }) => {
    await page.goto(`${ORIGINS.adminOk}/admin/index.html`);

    await expect(page.getByRole('status')).toContainText('All systems OK');
  });

  test('shows the API address the admin was built for', async ({ page }) => {
    await page.goto(`${ORIGINS.adminOk}/admin/`);

    await expect(page.getByText(`API address: ${ORIGINS.api}`)).toBeVisible();
  });

  test('"Check again" asks the API a second time', async ({ page }) => {
    const healthRequests: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'GET' && request.url() === `${ORIGINS.api}/health`) {
        healthRequests.push(request.url());
      }
    });

    await page.goto(`${ORIGINS.adminOk}/admin/`);
    await expect(page.getByRole('status')).toContainText('All systems OK');
    expect(healthRequests).toHaveLength(1);

    await page.getByRole('button', { name: 'Check again' }).click();
    await expect.poll(() => healthRequests.length).toBe(2);
    await expect(page.getByRole('status')).toContainText('All systems OK');
  });
});
