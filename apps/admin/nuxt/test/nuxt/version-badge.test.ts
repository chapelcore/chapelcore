// version-badge.test.ts — the admin's version badge: "ChapelCore <version>" beside the symbol.
// Why: phase-2.md §6.5: the version is written only in version.json, and the symbol is
// decoration beside the words.
// How it connects: mounts app/components/VersionBadge.vue in Vitest's `nuxt` project with
// buildInfo replaced, so a version typed into the badge would fail. jsdom applies no styles, so
// which symbol shows, the colors and the font are checked by e2e/tests/.
import { afterEach, describe, expect, it } from 'vitest';
import { enableAutoUnmount } from '@vue/test-utils';
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import symbolDark from '../../../../../libs/shared/brand/graphite/logo/chapelcore-symbol-dark.svg';
import symbolLight from '../../../../../libs/shared/brand/graphite/logo/chapelcore-symbol-light.svg';
import VersionBadge from '~/components/VersionBadge.vue';

mockNuxtImport('buildInfo', () => ({ version: '9.8.7', codename: null }));

enableAutoUnmount(afterEach);

describe('the version badge', () => {
  it('says "ChapelCore" and the version the build was made from', async () => {
    const badge = await mountSuspended(VersionBadge);
    expect(badge.text()).toBe('ChapelCore 9.8.7');
  });

  it("holds the symbol's light and dark files, hidden from screen readers", async () => {
    const badge = await mountSuspended(VersionBadge);
    const images = badge
      .findAll('img')
      .map((image) => [image.attributes('src'), image.attributes('alt')]);
    expect(images).toEqual([
      [symbolLight, ''],
      [symbolDark, ''],
    ]);
    expect(symbolLight).not.toBe(symbolDark);
  });
});
