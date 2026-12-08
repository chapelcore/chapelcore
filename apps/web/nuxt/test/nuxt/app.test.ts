// app.test.ts — the web's coming-soon placeholder page.
// Why: phase-1.md §6.5: until Phase 2, the public site is one page, "site name — new website
// coming soon", with the version in the footer. The name comes from CHAPELCORE_SITE_NAME
// (ChapelCore when unset, E5) and the version from version.json, never hardcoded
// (DOMAIN-MODEL universal rule 12).
// How it connects: mounts app/app.vue in Vitest's `nuxt` project (@nuxt/test-utils, jsdom),
// which clears CHAPELCORE_API_BASE and CHAPELCORE_SITE_NAME so the result doesn't depend on
// your local .env; a set name is put into the runtime config by the test. That the text is in
// the prerendered HTML is checked by this checkpoint's "View source" step and by 1.8's
// Playwright suite with JavaScript off. The build settings are tested in
// test/unit/build-settings.test.ts.
import { afterEach, describe, expect, it } from 'vitest';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { useRuntimeConfig } from '#imports';
import versionFile from '../../../../../version.json';
import App from '~/app.vue';

afterEach(() => {
  useRuntimeConfig().public.siteName = 'ChapelCore';
});

describe('the web placeholder page', () => {
  it('names the site (ChapelCore when unset) and says a new website is coming soon', async () => {
    const page = await mountSuspended(App);
    expect(page.html()).toContain('<h1>ChapelCore</h1>');
    expect(page.get('main p').text()).toBe('New website coming soon.');
  });

  it("shows the church's name when CHAPELCORE_SITE_NAME is set", async () => {
    useRuntimeConfig().public.siteName = 'Libby Church of the Nazarene';
    const page = await mountSuspended(App);
    expect(page.get('main h1').text()).toBe('Libby Church of the Nazarene');
  });

  it('shows the version from version.json in the footer, outside the main text', async () => {
    const page = await mountSuspended(App);
    expect(page.get('footer').text()).toBe(`Version ${versionFile.version}`);
    expect(page.get('main').text()).not.toContain(versionFile.version);
  });

  it('is served from the site root and talks to the local API in tests', () => {
    const config = useRuntimeConfig();
    expect(config.app.baseURL).toBe('/');
    expect(config.public.apiBase).toBe('http://localhost:8000');
    expect(config.public.siteName).toBe('ChapelCore');
  });
});
