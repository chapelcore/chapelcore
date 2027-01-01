// app.test.ts — the web's root component.
// Why: phase-2.md §6.5: app.vue shows the page for the address, so the site can have more
// than one.
// How it connects: mounts app/app.vue in Vitest's `nuxt` project at the start address. The
// page itself is tested in home-page.test.ts.
import { describe, expect, it } from 'vitest';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import App from '~/app.vue';
import HomePage from '~/pages/index.vue';

describe("the web's root component", () => {
  it('shows the coming-soon page at the start address', async () => {
    const app = await mountSuspended(App, { route: '/' });
    expect(app.findComponent(HomePage).exists()).toBe(true);
    expect(app.get('h1').text()).toBe('ChapelCore');
  });
});
