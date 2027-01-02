// visual.spec.ts — does anything look different from the last pictures that were approved?
// Why: phase-2.md §6.7: a change of look that nobody meant must fail a pull request, with the
// pictures before and after to compare. The other tests check behavior and accessibility, which
// a wrong color or a lost spacing rule can pass.
// How it connects: Chromium only (playwright.config.ts, which also sets the tolerance), against
// the admin (:3101) and the site built with Libby's name and logo (:3103). The approved pictures
// are in visual.spec.ts-snapshots/. They are made in CI by
// .github/workflows/visual-baselines.yml, since another machine draws text slightly differently,
// so a run outside CI skips this file unless CHAPELCORE_VISUAL=1. Never commit pictures made
// that way: they have the same names as CI's.
import { expect, test, type Page } from '@playwright/test';
import { ORIGINS } from '../stack/settings.mjs';
import { hydrated } from './support/hydration.js';
import { readVersion } from './support/version.js';

const CHURCH = 'Libby Church of the Nazarene';
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

test.skip(
  process.env.CI === undefined && process.env.CHAPELCORE_VISUAL !== '1',
  'Screenshots are compared in CI. Set CHAPELCORE_VISUAL=1 to run them here.',
);

interface Shot {
  readonly name: string;
  readonly size: { readonly width: number; readonly height: number };
  /** How many pieces of text on the page name the version. */
  readonly versions: number;
  /** Open the page and wait until it has finished rendering. */
  readonly open: (page: Page) => Promise<void>;
}

async function openAdmin(page: Page): Promise<void> {
  await page.goto(`${ORIGINS.adminOk}/admin/`);
  await expect(page.getByRole('status')).toContainText('All systems OK');
}

// The top bar's badge, then the admin's and the API's versions.
const ADMIN = { versions: 3, open: openAdmin };

const SHOTS: readonly Shot[] = [
  { name: 'admin', size: DESKTOP, ...ADMIN },
  { name: 'admin-phone', size: PHONE, ...ADMIN },
  {
    name: 'coming-soon',
    size: DESKTOP,
    versions: 1,
    open: async (page) => {
      await page.goto(`${ORIGINS.webLogo}/`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(CHURCH);
      // The page is prerendered: until its script takes over, what the test writes is undone.
      await hydrated(page);
    },
  },
  {
    name: 'design',
    size: DESKTOP,
    versions: 0,
    open: async (page) => {
      await page.goto(`${ORIGINS.webLogo}/design`);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(CHURCH);
      await hydrated(page);
    },
  },
];

/**
 * Write fixed words over the text that changes with no change of look: the version, the release
 * codename and the API's address. Painting a box over them (`mask`) would not do: the box has
 * the size of the text, so a longer version number would still move what is beside the badge.
 * Returns how many pieces of text named the version.
 */
async function holdStill(page: Page): Promise<number> {
  const { version, codename } = await readVersion();
  return page.evaluate(
    ({ version, codename, api }) => {
      let versions = 0;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        // The address first: its numbers could look like a version.
        let text = (node.textContent ?? '').replaceAll(api, 'https://api.example.org');
        if (text.includes(version)) versions += 1;
        text = text.replaceAll(version, '0.0.0');
        if (codename !== null) text = text.replaceAll(`(${codename})`, '');
        if (text !== node.textContent) node.textContent = text;
      }
      return versions;
    },
    { version, codename, api: ORIGINS.api },
  );
}

for (const shot of SHOTS) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${shot.name} looks as approved: ${scheme}`, async ({ page }) => {
      await page.setViewportSize(shot.size);
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await shot.open(page);
      // A picture taken before the fonts and images arrive would differ from run to run.
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((image) => image.decode()));
      });
      // Fails here, not at the next release, if the version is no longer found.
      expect(await holdStill(page)).toBe(shot.versions);
      await expect(page).toHaveScreenshot(`${shot.name}-${scheme}.png`, { fullPage: true });
    });
  }
}
