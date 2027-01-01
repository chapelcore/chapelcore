// app.test.ts — the admin's root component and the settings its build bakes in.
// Why: phase-2.md §6.5: app.vue draws the page for the address inside a layout, so what
// surrounds the pages is written once. The church's name is a build setting (G16).
// How it connects: mounts app/app.vue in Vitest's `nuxt` project at the start address, with
// useApiClient() replaced by a stub that never answers. The page itself is tested in
// status-page.test.ts.
import { describe, expect, it } from 'vitest';
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { NuxtLayout } from '#components';
import { useRouter, useRuntimeConfig } from '#imports';
import App from '~/app.vue';
import StatusPage from '~/pages/index.vue';

mockNuxtImport('useApiClient', () => () => ({ getHealth: () => new Promise(() => undefined) }));

describe("the admin's root component", () => {
  it('shows the status page at the start address, inside a layout', async () => {
    const app = await mountSuspended(App, { route: '/' });
    expect(app.findComponent(NuxtLayout).findComponent(StatusPage).exists()).toBe(true);
    expect(app.get('h1').text()).toBe('ChapelCore Admin');
  });

  it("holds the page in the shell's one <main>, under its top bar", async () => {
    const app = await mountSuspended(App, { route: '/' });
    expect(app.findAll('main')).toHaveLength(1);
    expect(app.get('main').findComponent(StatusPage).exists()).toBe(true);
    expect(app.get('header .admin-church').text()).toBe('ChapelCore');
  });

  it('has a route at /index.html too, the file the host serves', () => {
    // the route table is asked: mounting at an address with no route would stay on /
    expect(useRouter().resolve('/index.html').matched).toHaveLength(1);
  });

  it('is named ChapelCore when the build is given no site name', () => {
    expect(useRuntimeConfig().public.siteName).toBe('ChapelCore');
  });
});
