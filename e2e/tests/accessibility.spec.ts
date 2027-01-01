// accessibility.spec.ts — can everyone use the admin and the site, in light and in dark?
// Why: phase-2.md §6.7: axe finds what rules can find; focus rings, the skip link, the top bar,
// the menu button, the logo files and the status page's error notice and drawn marks need
// assertions of their own.
// How it connects: runs in Chromium and Firefox against the built admin (:3101, and :3102 for
// the database-down API), the plain site (:3100) and the site built with Libby's name and logo
// (:3103); stack/build-sites.mjs sets those names. Roles and names are the ones the apps must
// keep. Screenshots are not taken here.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ORIGINS } from '../stack/settings.mjs';
import { expectNoAxeProblems } from './support/axe.js';
import { expectFocusRings, expectNothingUnderTopBar } from './support/focus.js';
import { hydrated } from './support/hydration.js';
import { expectDraws } from './support/logos.js';
import { SCHEMES, emulate, override, schemeRadio } from './support/scheme.js';
import { everyTokenColor, tokenColors } from './support/tokens.js';
import { readVersion } from './support/version.js';

const CHURCH = 'Libby Church of the Nazarene';
const SEAL = 'theme/libby/logo/libby-naz-seal';
const SYMBOL = 'brand/graphite/logo/chapelcore-symbol';
const PHONE = { width: 390, height: 844 };

interface Screen {
  readonly name: string;
  readonly hasSwitch: boolean;
  /** Open the page and wait until it has finished rendering. */
  readonly open: (page: Page) => Promise<void>;
}

async function openAdmin(page: Page, origin: string, summary: string): Promise<void> {
  await page.goto(`${origin}/admin/`);
  await expect(page.getByRole('status')).toContainText(summary);
}

/** Is the element what is drawn at its own middle? A clipped or covered one is not. */
async function isOnTop(element: Locator): Promise<boolean> {
  return element.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return node.contains(
      document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
    );
  });
}

const ADMIN: Screen = {
  name: 'admin, all systems OK',
  hasSwitch: true,
  open: (page) => openAdmin(page, ORIGINS.adminOk, 'All systems OK'),
};

const DESIGN: Screen = {
  name: 'the design page',
  hasSwitch: true,
  open: async (page) => {
    await page.goto(`${ORIGINS.webLogo}/design`);
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toContainText(/design system/i);
    await expect(heading).toContainText(CHURCH);
    await hydrated(page);
  },
};

async function openSite(page: Page, origin: string, name: string): Promise<void> {
  await page.goto(`${origin}/`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

/**
 * The admin with its error notice showing. The report is refused, so nothing reaches the API
 * (which takes only a few reports a minute) and the notice says it couldn't be reported.
 */
async function openWithNotice(page: Page): Promise<void> {
  await page.route(`${ORIGINS.api}/diagnostics/client-errors`, (route) => route.abort());
  await ADMIN.open(page);
  await page.getByRole('button', { name: 'Test error reporting' }).click();
  await expect(page.getByRole('alert')).toContainText('It could not be reported');
}

const SCREENS: readonly Screen[] = [
  ADMIN,
  { name: 'admin, error notice shown', hasSwitch: true, open: openWithNotice },
  {
    name: 'admin, database down',
    hasSwitch: true,
    open: (page) => openAdmin(page, ORIGINS.adminDbDown, 'The API reports a problem'),
  },
  {
    name: 'admin, API unreachable',
    hasSwitch: true,
    open: async (page) => {
      // The browser is refused the request, as when nothing answers.
      await page.route(`${ORIGINS.api}/health`, (route) => route.abort('connectionrefused'));
      await openAdmin(page, ORIGINS.adminOk, "Can't reach the API");
    },
  },
  {
    name: 'coming-soon page',
    hasSwitch: false,
    open: (page) => openSite(page, ORIGINS.web, 'E2E Test Church'),
  },
  {
    name: 'coming-soon page with the logo',
    hasSwitch: false,
    open: (page) => openSite(page, ORIGINS.webLogo, CHURCH),
  },
  DESIGN,
];

test.describe('axe finds nothing', () => {
  for (const screen of SCREENS) {
    for (const scheme of SCHEMES) {
      test(`${screen.name}: ${scheme.name}`, async ({ page }) => {
        // The design page holds every component, so it takes longest.
        test.slow(screen === DESIGN);
        const surface = await tokenColors('surface');
        await emulate(page, scheme);
        await screen.open(page);
        await override(page, scheme, screen.hasSwitch);
        // The page wears the theme in the colors asked for: axe would pass just as well on a
        // page that the switch didn't change.
        await expect(page.locator('body')).toHaveCSS('background-color', surface[scheme.shows]);
        await expectNoAxeProblems(page);
      });
    }
  }
});

test.describe('keyboard', () => {
  test('Tab reaches the skip link first, and it moves focus to the main content', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ADMIN.open(page);

    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeFocused();
    // Really on screen: tall enough to read and to hit, and nothing drawn over it.
    await expect(skip).toBeInViewport();
    expect((await skip.boundingBox())?.height).toBeGreaterThanOrEqual(24);
    await expect.poll(() => isOnTop(skip)).toBe(true);

    await page.keyboard.press('Enter');
    const main = page.getByRole('main');
    await expect(main).toBeFocused();
    // Its ring is drawn inside it: outside, the top bar and the window's edges would cut it off.
    await expect(main).toHaveCSS('outline-style', 'solid');
    await expect(main).toHaveCSS('outline-offset', '-2px');
  });

  for (const system of ['light', 'dark'] as const) {
    test(`every focusable element of the admin has the focus ring: ${system}`, async ({ page }) => {
      const colors = await tokenColors('focus');
      await page.emulateMedia({ colorScheme: system, reducedMotion: 'reduce' });
      await ADMIN.open(page);

      const stops = await expectFocusRings(page, colors[system]);
      // The skip link, the nav link, the chosen radio and the two buttons.
      expect(stops.map((stop) => stop.kind)).toEqual(
        expect.arrayContaining(['a', 'radio', 'button']),
      );
      expect(stops.length).toBeGreaterThanOrEqual(5);
    });

    test(`every focusable element of the admin's open menu has it: ${system}`, async ({ page }) => {
      const colors = await tokenColors('focus');
      await page.emulateMedia({ colorScheme: system, reducedMotion: 'reduce' });
      await page.setViewportSize(PHONE);
      await ADMIN.open(page);
      const menu = page.getByRole('button', { name: 'Menu' });
      await expect(menu).toBeVisible();
      await menu.click();
      await expect(page.getByRole('link', { name: 'Status' })).toBeVisible();

      const stops = await expectFocusRings(page, colors[system]);
      expect(stops.length).toBeGreaterThanOrEqual(6);
    });

    test(`every focusable element of the design page has the focus ring: ${system}`, async ({
      page,
    }) => {
      test.slow();
      const colors = await tokenColors('focus');
      await page.emulateMedia({ colorScheme: system, reducedMotion: 'reduce' });
      await DESIGN.open(page);

      const stops = await expectFocusRings(page, colors[system]);
      // Every kind of control the component library draws.
      expect(stops.map((stop) => stop.kind)).toEqual(
        expect.arrayContaining(['a', 'button', 'radio', 'text', 'email', 'textarea', 'select']),
      );
    });
  }

  for (const size of [
    { width: 1280, height: 360 },
    { width: 390, height: 500 },
  ]) {
    test(`the top bar never hides the focused element, ${String(size.width)}px wide`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await ADMIN.open(page);
      await expectNothingUnderTopBar(page);
    });
  }
});

test.describe('the admin shell', () => {
  test('keeps enough clear for a church name that takes two lines', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 360 });
    await ADMIN.open(page);
    // Any church sets its own name; this one takes two lines beside the badge and the switch.
    await page
      .getByRole('banner')
      .getByText(CHURCH)
      .evaluate((name) => {
        name.textContent = 'The First Church of the Nazarene of the Kootenai River Valley at Libby';
      });
    const { bar, clear } = await page.evaluate(() => ({
      bar: document.querySelector('header')?.getBoundingClientRect().height ?? 0,
      clear: Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
    }));
    // Taller than one line's bar, or the name didn't wrap and nothing is proved.
    expect(bar).toBeGreaterThan(64);
    expect(clear).toBeGreaterThanOrEqual(bar);
  });

  test('at 320px, with the menu open, nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await ADMIN.open(page);
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('link', { name: 'Status' })).toBeVisible();

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });

  test('has one banner with the church name, one navigation named "Admin" and one main', async ({
    page,
  }) => {
    await ADMIN.open(page);

    const nav = page.getByRole('navigation', { name: 'Admin' });
    await expect(nav).toHaveCount(1);
    await expect(nav.getByRole('link', { name: 'Status' })).toBeVisible();
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('banner').getByText(CHURCH)).toBeVisible();
    await expect(page.getByRole('main')).toHaveCount(1);
  });

  test('on a narrow screen, the menu button opens and closes the navigation', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await ADMIN.open(page);
    const menu = page.getByRole('button', { name: 'Menu' });
    const nav = page.getByRole('navigation', { name: 'Admin', includeHidden: true });

    await expect(menu).toBeVisible();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toHaveCount(1);
    await expect(nav).toBeHidden();
    const id = (await menu.getAttribute('aria-controls')) ?? '';
    await expect(page.locator(`[id="${id}"]`).locator('xpath=descendant-or-self::nav')).toHaveCount(
      1,
    );

    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(nav.getByRole('link', { name: 'Status' })).toBeVisible();

    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();
  });

  test('Escape closes the menu and puts focus back on its button', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await ADMIN.open(page);
    const menu = page.getByRole('button', { name: 'Menu' });
    await menu.click();
    // From the button, Tab goes through the open menu next.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Status' })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
  });

  test('choosing a page closes the menu and moves focus to the main content', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await ADMIN.open(page);
    const menu = page.getByRole('button', { name: 'Menu' });
    await menu.click();

    await page.getByRole('link', { name: 'Status' }).press('Enter');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('main')).toBeFocused();
  });

  test('on a wide screen, the navigation shows without a menu button', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await ADMIN.open(page);

    await expect(page.getByRole('navigation', { name: 'Admin' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu' })).toBeHidden();
  });
});

test.describe('the status page', () => {
  test('its error notice takes no room until there is one, then sits on danger-bg', async ({
    page,
  }) => {
    const danger = await tokenColors('danger-bg');
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await page.route(`${ORIGINS.api}/diagnostics/client-errors`, (route) => route.abort());
    await ADMIN.open(page);

    const notice = page.getByRole('alert');
    await expect(notice).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    // No room: neither a box of its own nor margins around it.
    for (const property of ['height', 'margin-top', 'margin-bottom']) {
      await expect(notice).toHaveCSS(property, '0px');
    }

    await page.getByRole('button', { name: 'Test error reporting' }).click();
    await expect(notice).toHaveCSS('background-color', danger.light);
  });

  test('draws its ✓ and ✕ marks itself, so no system font does', async ({ page }) => {
    await page.goto(`${ORIGINS.adminDbDown}/admin/`);
    await expect(page.getByRole('status')).toContainText('The API reports a problem');

    for (const mark of ['✓', '✕']) {
      const element = page.locator(`[aria-hidden="true"][data-mark="${mark}"]`).first();
      await expect(element).toBeAttached();
      const drawn = await element.evaluate((node) => {
        const words = getComputedStyle(node.parentElement as Element).color;
        // The sides of a box each mark is drawn with: a check is one box's right and bottom
        // edges, a cross is the start edge of two turned bars.
        const strokes: [string, string][] =
          node.getAttribute('data-mark') === '✓'
            ? [
                ['::before', 'right'],
                ['::before', 'bottom'],
              ]
            : [
                ['::before', 'left'],
                ['::after', 'left'],
              ];
        return {
          // The character stays in the page, moved out of its box.
          overflow: getComputedStyle(node).overflow,
          indent: getComputedStyle(node).textIndent,
          strokes: strokes.map(([part, side]) => {
            const style = getComputedStyle(node, part);
            return (
              style.content === '""' &&
              // A stroke with no length would be invisible.
              Number.parseFloat(style.height) > 0 &&
              style.getPropertyValue(`border-${side}-style`) === 'solid' &&
              Number.parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0 &&
              style.getPropertyValue(`border-${side}-color`) === words
            );
          }),
        };
      });
      expect(drawn, mark).toEqual({ overflow: 'hidden', indent: '200%', strokes: [true, true] });
    }
  });
});

test.describe("the design page's samples", () => {
  for (const system of ['light', 'dark'] as const) {
    test(`each color token's sample is drawn in its color: ${system}`, async ({ page }) => {
      const expected = await everyTokenColor(system);
      await page.emulateMedia({ colorScheme: system, reducedMotion: 'reduce' });
      await DESIGN.open(page);

      const drawn = await page.locator('[data-token]').evaluateAll((rows) =>
        rows.map((row) => {
          const style = getComputedStyle(row.querySelector('.design-sample') ?? row);
          return {
            name: row.getAttribute('data-token') ?? '',
            background: style.backgroundColor,
            text: style.color,
            ui: style.borderTopColor,
            decorative: style.borderTopColor,
          };
        }),
      );
      expect(
        Object.fromEntries(
          drawn.map((sample) => [sample.name, sample[expected[sample.name]?.role ?? 'text']]),
        ),
      ).toEqual(
        Object.fromEntries(Object.entries(expected).map(([name, token]) => [name, token.color])),
      );
    });
  }
});

test.describe('logos', () => {
  for (const scheme of SCHEMES) {
    const file = scheme.shows === 'dark' ? '-color-dark.svg' : '-color.svg';

    test(`the coming-soon page shows the seal for its scheme: ${scheme.name}`, async ({ page }) => {
      await emulate(page, scheme);
      await openSite(page, ORIGINS.webLogo, CHURCH);
      await override(page, scheme, false);

      const seal = page.locator('img').filter({ visible: true });
      await expect(seal).toHaveCount(1);
      await expect(seal).toHaveAttribute('alt', '');
      await expectDraws(seal, `${SEAL}${file}`);
      // Below 96px the Bible and cross can't be read (§6.5).
      expect((await seal.boundingBox())?.width).toBeGreaterThanOrEqual(96);
    });

    test(`the version badge shows the symbol for its scheme: ${scheme.name}`, async ({ page }) => {
      const { version } = await readVersion();
      await emulate(page, scheme);
      await ADMIN.open(page);
      await override(page, scheme, true);

      const bar = page.getByRole('banner');
      await expect(bar.getByText(`ChapelCore ${version}`)).toBeVisible();
      const symbol = bar.locator('img').filter({ visible: true });
      await expect(symbol).toHaveCount(1);
      await expect(symbol).toHaveAttribute('alt', '');
      await expectDraws(symbol, `${SYMBOL}-${scheme.shows}.svg`);
    });
  }

  /** The design page's logo files, by their captions: the file, and the panel it is drawn for. */
  const PANELS = ['seal', 'seal-plain', 'mark'].flatMap((form) => {
    const name = { seal: 'Seal', 'seal-plain': 'Plain seal', mark: 'Mark' }[form] ?? form;
    return [
      { caption: `${name}, color`, file: `${form}-color`, panel: 'light' },
      { caption: `${name}, gray`, file: `${form}-gray`, panel: 'light' },
      { caption: `${name}, color for dark`, file: `${form}-color-dark`, panel: 'dark' },
      { caption: `${name}, white`, file: `${form}-white`, panel: 'dark' },
    ] as const;
  });

  test('the design page draws each logo file', async ({ page }) => {
    await DESIGN.open(page);
    await expect(page.locator('figure img')).toHaveCount(PANELS.length);
    for (const { caption, file } of PANELS) {
      const figure = page.getByRole('figure').filter({ hasText: new RegExp(`^${caption}$`) });
      const image = figure.getByRole('img', { name: CHURCH });
      await expect(image).toBeVisible();
      await expectDraws(image, `theme/libby/logo/libby-naz-${file}.svg`);
      // Below 96px the Bible and cross can't be read (§6.5).
      expect((await image.boundingBox())?.width).toBeGreaterThanOrEqual(96);
    }
  });

  for (const scheme of SCHEMES) {
    test(`the design page's logo panels keep their own backgrounds: ${scheme.name}`, async ({
      page,
    }) => {
      const surface = await tokenColors('surface');
      await emulate(page, scheme);
      await DESIGN.open(page);
      await override(page, scheme, true);

      for (const { caption, panel } of PANELS) {
        const figure = page.getByRole('figure').filter({ hasText: new RegExp(`^${caption}$`) });
        await expect(figure.locator('div'), caption).toHaveCSS('background-color', surface[panel]);
      }
    });
  }

  test('a site built without the logo setting shows no picture', async ({ page }) => {
    await openSite(page, ORIGINS.web, 'E2E Test Church');
    await expect(page.locator('img')).toHaveCount(0);
  });

  test('its design page shows no picture either', async ({ page }) => {
    await page.goto(`${ORIGINS.web}/design`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/design system/i);
    await expect(page.locator('img')).toHaveCount(0);
  });
});

test.describe('the scheme switch after Back', () => {
  for (const screen of [ADMIN, DESIGN]) {
    test(`shows the stored choice, not the one the page was left with: ${screen.name}`, async ({
      page,
      context,
    }) => {
      await screen.open(page);
      const light = schemeRadio(page, 'Light');
      await expect(light).toBeVisible();
      await light.check();
      // The choice took: without this, the rest could pass with nothing ever chosen.
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      const address = page.url();

      // Leave, and change the stored choice from another tab of the same site.
      await page.goto('about:blank');
      const other = await context.newPage();
      await other.goto(address);
      await other.evaluate(() => {
        window.localStorage.setItem('chapelcore-color-scheme', 'dark');
      });
      await other.close();

      await page.goBack();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(schemeRadio(page, 'Dark')).toBeChecked();
      await expect(light).not.toBeChecked();
    });
  }
});
