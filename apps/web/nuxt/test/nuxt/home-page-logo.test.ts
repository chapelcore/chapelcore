// home-page-logo.test.ts — the coming-soon page in a build with the church's logo.
// Why: phase-2.md §6.5: the seal shows above the name, as a light and a dark file in two <img>
// elements (never <picture media>, which can't see data-theme), with an empty alt because the
// name is right beside it.
// How it connects: the logo is chosen when the site is built (`#church-logo` in nuxt.config.ts),
// and the tests run without the setting, so this file stands a logo in. It has its own file
// because vi.mock applies to a whole file. That a built site holds the right artwork, or none,
// is checked by e2e/tests/web-build.spec.ts.
import { describe, expect, it, vi } from 'vitest';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import HomePage from '~/pages/index.vue';

vi.mock('#church-logo', () => ({
  churchLogo: { light: '/seal-light.svg', dark: '/seal-dark.svg' },
}));

describe('the coming-soon page with a church logo', () => {
  it('shows the light and the dark seal above the name, both with an empty alt', async () => {
    const page = await mountSuspended(HomePage);
    const seals = page.get('main').findAll('img');
    expect(seals.map((seal) => seal.attributes('src'))).toEqual([
      '/seal-light.svg',
      '/seal-dark.svg',
    ]);
    expect(seals.map((seal) => seal.attributes('alt'))).toEqual(['', '']);
    expect(seals[0]?.classes()).toContain('church-seal--light');
    expect(seals[1]?.classes()).toContain('church-seal--dark');
    expect(page.find('picture').exists()).toBe(false);
    expect(page.html().indexOf('<img')).toBeLessThan(page.html().indexOf('<h1'));
  });

  it("takes Libby's color seals for the libby setting", async () => {
    const { churchLogo } = await import('~/church-logo/libby');
    expect(churchLogo?.light).toMatch(/libby-naz-seal-color\.svg/);
    expect(churchLogo?.dark).toMatch(/libby-naz-seal-color-dark\.svg/);
  });
});
