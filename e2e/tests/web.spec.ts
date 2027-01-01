// web.spec.ts — the public site's placeholder page and design page, with JavaScript off and on.
// Why: the site is prerendered to static HTML so its text must show with no JavaScript at
// all, and the site must not send anything to the API (the site reports only unexpected errors, and the placeholder has none).
// It wears Libby's theme with fonts from its own server, and a church's logo and icons only when
// built with the logo setting (phase-2.md §6.5 and §6.6).
// How it connects: runs in Chromium and Firefox against the site built for the API on
// 127.0.0.1:8100, served at :3100 as "E2E Test Church" and at :3103 with Libby's name and logo
// (stack/build-sites.mjs). The version comes from version.json (support/version.ts).
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { ORIGINS } from '../stack/settings.mjs';
import { hydrated } from './support/hydration.js';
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

/** A file of libs/shared/, as it is in the repository. */
const shared = (path: string) => readFile(new URL(`../../libs/shared/${path}`, import.meta.url));

/** The icons a page's head names. */
const ICON_LINKS =
  'head link[rel="icon"], head link[rel="apple-touch-icon"], head link[rel="manifest"]';

test.describe("the site's look", () => {
  test('is set in Cinzel, Lora and DM Sans, and asks no other server for anything', async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));
    await page.goto(`${ORIGINS.web}/`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('font-family', /^"?Cinzel/);
    await expect(page.getByText('New website coming soon.')).toHaveCSS('font-family', /^"?Lora/);
    await expect(page.getByRole('contentinfo')).toHaveCSS('font-family', /^"?DM Sans/);
    // Asking for a family by name downloads nothing: these are the files that arrived.
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.fonts]
            .filter((face) => face.status === 'loaded')
            .map((face) => face.family.replaceAll('"', ''))
            .sort(),
        ),
      )
      .toEqual(['Cinzel', 'DM Sans', 'Lora']);
    expect(requests.filter((url) => !url.startsWith(`${ORIGINS.web}/`))).toEqual([]);
  });

  test("serves each font's license text", async ({ request }) => {
    for (const family of ['atkinson-hyperlegible-next', 'cinzel', 'dm-sans', 'lora']) {
      const served = await request.get(`${ORIGINS.web}/licenses/fonts/${family}/OFL.txt`);
      const original = await shared(`fonts/${family}/OFL.txt`);
      expect((await served.body()).equals(original), family).toBe(true);
    }
  });

  test('names no icons without the logo setting', async ({ page }) => {
    await page.goto(`${ORIGINS.web}/`);
    await expect(page.locator(ICON_LINKS)).toHaveCount(0);
  });

  test("with it, links the church's icons and serves them unchanged", async ({ page, request }) => {
    await page.goto(`${ORIGINS.webLogo}/`);
    for (const [link, file] of [
      ['[rel="icon"][sizes="32x32"]', 'favicon.ico'],
      ['[rel="icon"][type="image/svg+xml"]', 'favicon.svg'],
      ['[rel="apple-touch-icon"]', 'apple-touch-icon.png'],
      ['[rel="manifest"]', 'site.webmanifest'],
    ] as const) {
      await expect(page.locator(`head link${link}`)).toHaveAttribute('href', `/${file}`);
    }
    // The manifest names the two large ones. A server that has no such file may answer with the
    // start page, so the bytes are compared.
    for (const file of [
      'favicon.ico',
      'favicon.svg',
      'apple-touch-icon.png',
      'site.webmanifest',
      'icon-192.png',
      'icon-512.png',
    ]) {
      const served = await request.get(`${ORIGINS.webLogo}/${file}`);
      const original = await shared(`theme/libby/logo/icons/${file}`);
      expect((await served.body()).equals(original), file).toBe(true);
    }
  });

  test.describe('with JavaScript off, in a dark system', () => {
    test.use({ javaScriptEnabled: false, colorScheme: 'dark' });

    test('shows one seal, the dark one', async ({ page }) => {
      await page.goto(`${ORIGINS.webLogo}/`);
      const seal = page.locator('img').filter({ visible: true });
      await expect(seal).toHaveCount(1);
      await expect(seal).toHaveAttribute('src', /libby-naz-seal-color-dark/);
    });
  });

  // A small phone, a desktop, a phone on its side, and a desktop window zoomed to 400%, where
  // only the 96px floor keeps the seal large enough.
  for (const size of [
    { width: 320, height: 568 },
    { width: 1280, height: 800 },
    { width: 640, height: 360 },
    { width: 320, height: 200 },
  ]) {
    const name = `${String(size.width)} by ${String(size.height)}`;
    test(`leaves clear space around the seal, ${name}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto(`${ORIGINS.webLogo}/`);
      const seal = page.locator('img').filter({ visible: true });
      await expect(seal).toHaveCount(1);
      const box = await seal.boundingBox();
      const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
      if (box === null || heading === null) {
        throw new Error('The seal or the name has no box.');
      }
      expect(box.width).toBeGreaterThanOrEqual(96);
      // At least 24px of plain page on each side of the whole seal.
      expect(box.y).toBeGreaterThanOrEqual(24);
      expect(box.x).toBeGreaterThanOrEqual(24);
      expect(size.width - (box.x + box.width)).toBeGreaterThanOrEqual(24);
      expect(heading.y - (box.y + box.height)).toBeGreaterThanOrEqual(24);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
    });
  }
});

test.describe('the design page', () => {
  test.describe('with JavaScript off', () => {
    test.use({ javaScriptEnabled: false });

    test('is prerendered with its heading and swatches, and is not indexed', async ({ page }) => {
      await page.goto(`${ORIGINS.web}/design`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'E2E Test Church design system',
      );
      await expect(page.locator('[data-swatch="forest-500"]')).toBeVisible();
      await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    });

    // Read from the HTML as served: Nuxt keeps these links in a <template>, which no selector
    // looks into, until its script unpacks them.
    test('its logo files are not fetched ahead by the coming-soon page', async ({ page }) => {
      const response = await page.goto(`${ORIGINS.webLogo}/`);
      const tags = (await response?.text())?.match(/<link [^>]*rel="prefetch"[^>]*>/g) ?? [];
      const pictures = tags.filter((tag) => tag.includes('as="image"'));
      // The whole list, so that finding no prefetch links at all doesn't pass.
      expect(pictures.map((tag) => /libby-naz-[a-z-]+/.exec(tag)?.[0]).sort()).toEqual([
        'libby-naz-seal-color',
        'libby-naz-seal-color-dark',
      ]);
    });
  });

  test('asks no other server for anything', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));
    await page.goto(`${ORIGINS.web}/design`);
    await expect(page.locator('[data-swatch="forest-500"]')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(requests.filter((url) => !url.startsWith(`${ORIGINS.web}/`))).toEqual([]);
  });

  test('its script takes the prerendered page over without a complaint', async ({ page }) => {
    const complaints: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') {
        complaints.push(message.text());
      }
    });
    page.on('pageerror', (error) => complaints.push(String(error)));
    await page.goto(`${ORIGINS.webLogo}/design`);
    await hydrated(page);
    expect(complaints).toEqual([]);
  });

  test('at 320px nothing scrolls sideways: its tables scroll in boxes of their own', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`${ORIGINS.webLogo}/design`);
    await expect(page.locator('[data-swatch="forest-500"]')).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
});
