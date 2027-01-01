// design-page.test.ts — the design page at /design, in a build without the logo setting.
// Why: phase-2.md §6.5: every color token with its pairs and ratios, the palette, the fonts,
// every component in every variant and the scheme switch; no logo.
// How it connects: mounts app/pages/design.vue in Vitest's `nuxt` project against the theme's
// own tokens.json and pairs.json. The logos are in design-page-logo.test.ts. The CSS rule each
// token and font needs is checked by test/unit/design-tokens.test.ts, and this file checks that
// each sample uses its rule.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pairsFile from '@chapelcore/theme/libby/pairs.json';
import tokens from '@chapelcore/theme/libby/tokens.json';
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { describe, expect, it, vi } from 'vitest';
import { useRoute } from '#imports';
import App from '~/app.vue';
import DesignPage from '~/pages/design.vue';

/** The shared stylesheet as written: an imported one is empty in a test run. */
const COMPONENTS_CSS = readFileSync(
  join(import.meta.dirname, '../../../../../libs/shared/theme/css/components.css'),
  'utf8',
);

/** The component library's components, by file name: a new one must be shown here too. */
const COMPONENTS = Object.keys(
  import.meta.glob('../../../../../libs/ts/vue/ui/src/components/*.vue'),
).map((path) => path.slice(path.lastIndexOf('/') + 1, -'.vue'.length));

// What the page itself asks of the head: the site-wide settings would say `noindex` too.
const { head } = vi.hoisted(() => ({ head: vi.fn() }));
mockNuxtImport('useHead', () => head);

describe('the design page', () => {
  it("is what /design shows, headed by the site's name", async () => {
    const app = await mountSuspended(App, { route: '/design' });
    // A route that doesn't exist would leave the app on /.
    expect(useRoute().path).toBe('/design');
    expect(app.get('h1').text()).toBe('ChapelCore design system');
  });

  it('has its own title and asks not to be indexed by itself', async () => {
    head.mockClear();
    await mountSuspended(DesignPage);
    expect(head).toHaveBeenCalledWith({
      title: 'ChapelCore design system',
      meta: [{ name: 'robots', content: 'noindex' }],
    });
  });

  it('lists every color token with its role and both colors', async () => {
    const page = await mountSuspended(DesignPage);
    for (const [name, token] of Object.entries(tokens.color)) {
      const row = page.get(`[data-token="${name}"]`);
      expect(row.get('th').text()).toBe(name);
      // After the sample, the cells in their columns' order.
      const cells = row.findAll('td').map((cell) => cell.text());
      expect(cells.slice(1), name).toEqual([token.role, token.light, token.dark, token.use]);
      // The sample is in the token's color, on the first background it is approved for.
      const sample = row.get('.design-sample').classes();
      expect(sample, name).toContain(`design-token--${name}`);
      if (token.role !== 'background') {
        const { on } = token as { on?: string[] };
        expect(sample, name).toContain(`design-token--${on?.[0] ?? 'surface-raised'}`);
      }
    }
    expect(page.findAll('[data-token]')).toHaveLength(Object.keys(tokens.color).length);
  });

  it('lists every approved pair with its ratios', async () => {
    const page = await mountSuspended(DesignPage);
    for (const pair of pairsFile.pairs) {
      const row = page.get(`[data-pair="${pair.foreground} on ${pair.background}"]`);
      const cells = row.findAll('td').map((cell) => cell.text());
      expect(cells.slice(1)).toEqual([
        `${String(pair.minimum)}:1`,
        `${pair.light.toFixed(2)}:1`,
        `${pair.dark.toFixed(2)}:1`,
      ]);
      expect(row.get('.design-sample').classes()).toEqual(
        expect.arrayContaining([
          `design-token--${pair.foreground}`,
          `design-token--${pair.background}`,
        ]),
      );
    }
    expect(page.findAll('[data-pair]')).toHaveLength(pairsFile.pairs.length);
  });

  it('shows every palette color as a swatch', async () => {
    const page = await mountSuspended(DesignPage);
    const names = Object.entries<string | Record<string, string>>(tokens.palette).flatMap(
      ([family, steps]) =>
        typeof steps === 'string' ? [family] : Object.keys(steps).map((s) => `${family}-${s}`),
    );
    for (const name of names) {
      const chip = page.get(`[data-swatch="${name}"] [aria-hidden="true"]`);
      expect(
        chip.classes().some((c) => c.endsWith(`-swatch-${name}`)),
        name,
      ).toBe(true);
    }
    expect(page.findAll('[data-swatch]')).toHaveLength(names.length);
  });

  it('shows each font', async () => {
    const page = await mountSuspended(DesignPage);
    for (const [name, stack] of Object.entries(tokens.font)) {
      const font = page.get(`[data-font="${name}"]`);
      expect(font.text()).toContain(stack);
      for (const specimen of font.findAll('.design-specimen')) {
        expect(specimen.classes()).toContain(`design-font--${name}`);
      }
      expect(font.findAll('.design-specimen').length).toBeGreaterThan(0);
    }
  });

  it('shows each font in the weights it is used in, and no italic where it has none', async () => {
    const page = await mountSuspended(DesignPage);
    const styles = (font: string) =>
      page
        .findAll(`[data-font="${font}"] .design-specimen`)
        .map((specimen) => specimen.classes().find((c) => c.startsWith('design-specimen--')));
    expect(styles('display')).toEqual(['design-specimen--semibold']);
    expect(styles('body')).toEqual(['design-specimen--regular', 'design-specimen--italic']);
    expect(styles('ui')).toEqual([
      'design-specimen--regular',
      'design-specimen--medium',
      'design-specimen--semibold',
      'design-specimen--italic',
    ]);
  });

  it('shows every component of the library', async () => {
    const page = await mountSuspended(DesignPage);
    expect(COMPONENTS.length).toBeGreaterThan(0);
    for (const component of COMPONENTS) {
      // CcSchemeSwitch → cc-scheme-switch, the class the component puts on its element.
      const name = component.replace(/(?<!^)[A-Z]/g, (c) => `-${c}`).toLowerCase();
      expect(page.find(`.${name}`).exists(), component).toBe(true);
    }
    // One switch: two would be two groups of the same name.
    expect(page.findAll('fieldset.cc-scheme-switch')).toHaveLength(1);
  });

  it('shows every variant of the buttons, badges, cards and fields', async () => {
    const page = await mountSuspended(DesignPage);
    for (const variant of ['primary', 'secondary', 'ghost']) {
      const button = `.cc-button--${variant}`;
      expect(page.find(`button${button}:not([disabled])`).exists(), button).toBe(true);
      expect(page.find(`button${button}[disabled]`).exists(), button).toBe(true);
      expect(page.find(`a${button}[href]`).exists(), button).toBe(true);
      expect(page.find(`a${button}[aria-disabled="true"]`).exists(), button).toBe(true);
    }
    // Every variant the shared stylesheet draws, so a new one must be shown here too.
    const variants = new Set(COMPONENTS_CSS.match(/\.cc-[a-z-]+--[a-z-]+/g));
    expect(variants.size).toBeGreaterThan(0);
    for (const variant of variants) {
      expect(page.find(variant).exists(), variant).toBe(true);
    }
    for (const featured of [':not(.cc-card--featured)', '.cc-card--featured']) {
      const cards = page.findAll(`.cc-card${featured}`);
      expect(cards.map((card) => card.find('.cc-card__header').exists()).sort()).toEqual([
        false,
        true,
      ]);
    }
    for (const control of [
      'input[type="text"]',
      'input[type="email"]',
      'textarea',
      'select',
      '[aria-invalid="true"]',
      '.cc-field__control[disabled]',
      '[placeholder]',
      '.cc-field__hint',
      '.cc-field__required',
    ]) {
      expect(page.find(control).exists(), control).toBe(true);
    }
  });

  it('shows no picture and no logo section without the logo setting', async () => {
    const page = await mountSuspended(DesignPage);
    expect(page.find('img').exists()).toBe(false);
    expect(page.find('#logos').exists()).toBe(false);
  });

  it('can be scrolled with the keyboard where a table is wider than the screen', async () => {
    const page = await mountSuspended(DesignPage);
    const boxes = page.findAll('table').map((table) => table.element.parentElement);
    expect(boxes).toHaveLength(2);
    for (const box of boxes) {
      expect(box?.getAttribute('tabindex')).toBe('0');
      expect(box?.getAttribute('role')).toBe('group');
      expect(box?.getAttribute('aria-label')).toBeTruthy();
    }
  });
});
