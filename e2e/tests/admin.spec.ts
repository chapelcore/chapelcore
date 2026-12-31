// admin.spec.ts — the admin's status page against the real API and a real database.
// Why: the component tests fake the API; this proves the built admin, in a real browser,
// reads the real API's answer and shows it correctly (phase-1.md §6.6, §7). It also proves
// what only a built admin has (phase-2.md §6.5): the head script that sets the stored color
// scheme before the app starts, the icons under /admin/ and the fonts' license texts.
// How it connects: runs in Chromium and Firefox against the admin built for the API on
// 127.0.0.1:8100 (served at :3101/admin/); the API's health comes from the real database,
// the scheduler heartbeat that global-setup.ts keeps fresh, and the stack's storage folder.
import { readFile } from 'node:fs/promises';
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

/** A file of libs/shared/, as it is in the repository. */
const shared = (path: string) => readFile(new URL(`../../libs/shared/${path}`, import.meta.url));

test.describe("the built admin's head and files", () => {
  test('sets the stored color scheme before the app starts', async ({ page }) => {
    await page.goto(`${ORIGINS.adminOk}/admin/`);
    await page.getByRole('radio', { name: 'Dark' }).check();

    // With the app's scripts refused, only the script in <head> can set it.
    let refused = 0;
    await page.route(/\/admin\/_nuxt\/.*\.js$/, (route) => {
      refused += 1;
      return route.abort();
    });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(refused).toBeGreaterThan(0);
    await expect(page.getByRole('banner')).toHaveCount(0);
    // In <head> and ahead of the stylesheet, so it has run before anything is painted.
    expect(
      await page.evaluate(() => {
        const script = [...document.head.querySelectorAll('script')].find((element) =>
          element.textContent.includes('chapelcore-color-scheme'),
        );
        const sheet = document.head.querySelector('link[rel="stylesheet"]');
        return Boolean(
          script &&
          sheet &&
          script.compareDocumentPosition(sheet) & Node.DOCUMENT_POSITION_FOLLOWING,
        );
      }),
    ).toBe(true);
  });

  test('links the graphite icons under /admin/, and serves them unchanged', async ({
    page,
    request,
  }) => {
    await page.goto(`${ORIGINS.adminOk}/admin/`);

    for (const [link, file] of [
      ['[rel="icon"][sizes="32x32"]', 'favicon.ico'],
      ['[rel="icon"][type="image/svg+xml"]', 'favicon.svg'],
      ['[rel="apple-touch-icon"]', 'apple-touch-icon.png'],
      ['[rel="manifest"]', 'site.webmanifest'],
    ] as const) {
      await expect(page.locator(`head link${link}`)).toHaveAttribute('href', `/admin/${file}`);
    }
    // The manifest names the last three, relative to itself. A server that has no such file may
    // answer with the start page, so the bytes are compared.
    for (const file of [
      'favicon.ico',
      'favicon.svg',
      'apple-touch-icon.png',
      'site.webmanifest',
      'icon-192.png',
      'icon-512.png',
      'icon-maskable-512.png',
    ]) {
      const served = await request.get(`${ORIGINS.adminOk}/admin/${file}`);
      const original = await shared(`brand/graphite/icons/${file}`);
      expect((await served.body()).equals(original), file).toBe(true);
    }
  });

  test("serves each font's license text", async ({ request }) => {
    for (const family of ['atkinson-hyperlegible-next', 'cinzel', 'dm-sans', 'lora']) {
      const served = await request.get(`${ORIGINS.adminOk}/admin/licenses/fonts/${family}/OFL.txt`);
      const original = await shared(`fonts/${family}/OFL.txt`);
      expect((await served.body()).equals(original), family).toBe(true);
    }
  });
});
