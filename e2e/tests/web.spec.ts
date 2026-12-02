// web.spec.ts — the public site's placeholder page, with JavaScript off and on.
// Why: the site is prerendered to static HTML so its text must show with no JavaScript at
// all, and the site must not send anything to the API (the site reports only unexpected errors, and the placeholder has none).
// How it connects: runs in Chromium and Firefox against the site built for the API on
// 127.0.0.1:8100 and served at 127.0.0.1:3100 (stack/build-sites.mjs sets the name
// "E2E Test Church"). The version comes from version.json (support/version.ts).
import { expect, test } from '@playwright/test';
import { ORIGINS } from '../stack/settings.mjs';
import { readVersion } from './support/version.js';

async function expectPlaceholder(page: import('@playwright/test').Page): Promise<void> {
  const { version } = await readVersion();
  await expect(page).toHaveTitle('E2E Test Church');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('E2E Test Church');
  await expect(page.getByText('New website coming soon.')).toBeVisible();
  await expect(page.getByText(`Version ${version}`)).toBeVisible();
}

test.describe('site placeholder page', () => {
  test.describe('with JavaScript off', () => {
    test.use({ javaScriptEnabled: false });

    test('shows the name, "coming soon" and the version from the prerendered HTML', async ({
      page,
    }) => {
      await page.goto(`${ORIGINS.web}/`);
      await expectPlaceholder(page);
    });
  });

  test('with JavaScript on, shows the same and sends nothing to the API', async ({ page }) => {
    const toApi: string[] = [];
    page.on('request', (request) => {
      if (request.url().startsWith(ORIGINS.api)) {
        toApi.push(`${request.method()} ${request.url()}`);
      }
    });

    await page.goto(`${ORIGINS.web}/`);
    await page.waitForLoadState('networkidle');
    await expectPlaceholder(page);
    expect(toApi).toEqual([]);
  });
});
