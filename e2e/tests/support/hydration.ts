// hydration.ts — waiting until a prerendered page's script has taken it over.
// Why: a prerendered page shows its controls before its script runs, and a click then is lost.
// Nuxt says when it has taken the page over.
// How it connects: used by accessibility.spec.ts, web.spec.ts and visual.spec.ts, on the
// prerendered pages they open.
import { expect, type Page } from '@playwright/test';

export async function hydrated(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const nuxt = window as unknown as { useNuxtApp?: () => { isHydrating?: boolean } };
        return nuxt.useNuxtApp?.().isHydrating;
      }),
    )
    .toBe(false);
}
