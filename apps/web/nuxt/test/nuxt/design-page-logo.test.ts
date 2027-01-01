// design-page-logo.test.ts — the design page in a build with the church's logo.
// Why: phase-2.md §6.5: each logo file on a fixed panel of its own background, whatever the
// scheme switch says.
// How it connects: the list is chosen when the site is built (`#church-logo-variants` in
// nuxt.config.ts) and the tests run without the setting, so this file stands two files in. It
// also checks that the libby list holds every drawing in the theme's logo/ folder, each for the
// right background. That a built site holds the right artwork, or none, is checked by
// e2e/tests/web-build.spec.ts.
import tokens from '@chapelcore/theme/libby/tokens.json';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { describe, expect, it, vi } from 'vitest';
import DesignPage from '~/pages/design.vue';

vi.mock('#church-logo-variants', () => ({
  churchLogoNote: 'About this artwork.',
  churchLogoVariants: [
    { form: 'Seal', version: 'gray', on: 'light', src: '/gray.svg', width: 256, height: 263 },
    { form: 'Mark', version: 'white', on: 'dark', src: '/white.svg', width: 256, height: 155 },
  ],
}));

const FILES = Object.keys(
  import.meta.glob('../../../../../libs/shared/theme/libby/logo/*.svg'),
).map((path) => path.slice(path.lastIndexOf('/') + 1));

describe('the design page with a church logo', () => {
  it('shows each file on the panel it is drawn for, named after the church', async () => {
    const page = await mountSuspended(DesignPage);
    expect(page.find('#logos').exists()).toBe(true);
    expect(page.text()).toContain('About this artwork.');
    const shown = page.findAll('.design-logos figure').map((figure) => ({
      src: figure.get('img').attributes('src'),
      alt: figure.get('img').attributes('alt'),
      panel: figure
        .get('div')
        .classes()
        .find((c) => c.includes('-swatch-'))
        ?.split('-swatch-')[1],
      caption: figure.get('figcaption').text(),
    }));
    expect(shown).toEqual([
      {
        src: '/gray.svg',
        alt: 'ChapelCore',
        panel: tokens.color.surface.light,
        caption: 'Seal, gray',
      },
      {
        src: '/white.svg',
        alt: 'ChapelCore',
        panel: tokens.color.surface.dark,
        caption: 'Mark, white',
      },
    ]);
  });

  it('lists every drawing of the libby logo, each for the background it is drawn for', async () => {
    const { churchLogoNote, churchLogoVariants } = await import('~/church-logo/libby-variants');
    expect(churchLogoNote).toContain('Church of the Nazarene');
    const forms = new Map([
      ['Seal', 'seal'],
      ['Plain seal', 'seal-plain'],
      ['Mark', 'mark'],
    ]);
    const colors = new Map([
      ['color', { file: 'color', on: 'light' }],
      ['gray', { file: 'gray', on: 'light' }],
      ['color for dark', { file: 'color-dark', on: 'dark' }],
      ['white', { file: 'white', on: 'dark' }],
    ]);
    const listed = churchLogoVariants.map((logo) => {
      const color = colors.get(logo.version);
      const file = `libby-naz-${forms.get(logo.form) ?? ''}-${color?.file ?? ''}.svg`;
      // The label says which file it is, and the file which background it is for.
      expect(logo.src, file).toContain(file);
      expect(logo.on, file).toBe(color?.on);
      return file;
    });
    expect(FILES.length).toBeGreaterThan(0);
    expect(listed.sort()).toEqual([...FILES].sort());
  });
});
