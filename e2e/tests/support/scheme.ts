// scheme.ts — the four ways a page can end up light or dark, and how a test gets it there.
// Why: a theme follows the system, and the color-scheme switch can override it either way with
// `data-theme` on <html> (phase-2.md §6.3 and §6.7), so both directions must be tested.
// How it connects: used by accessibility.spec.ts and admin.spec.ts. Call emulate() before the
// page loads and override() once it is ready.
import { expect, type Page } from '@playwright/test';

export interface Scheme {
  readonly name: string;
  readonly system: 'light' | 'dark';
  /** What the switch is set to, against the system; absent for "follow the system". */
  readonly override?: 'light' | 'dark';
  /** The colors the page ends up in. */
  readonly shows: 'light' | 'dark';
}

export const SCHEMES: readonly Scheme[] = [
  { name: 'light system', system: 'light', shows: 'light' },
  { name: 'dark system', system: 'dark', shows: 'dark' },
  { name: 'light system, set to dark', system: 'light', override: 'dark', shows: 'dark' },
  { name: 'dark system, set to light', system: 'dark', override: 'light', shows: 'light' },
];

/** The system's scheme, with motion reduced so that nothing is caught halfway through a fade. */
export async function emulate(page: Page, scheme: Scheme): Promise<void> {
  await page.emulateMedia({ colorScheme: scheme.system, reducedMotion: 'reduce' });
}

/** One radio of the color-scheme switch. */
export function schemeRadio(page: Page, label: 'System' | 'Light' | 'Dark') {
  return page.getByRole('group', { name: 'Color scheme' }).getByRole('radio', { name: label });
}

/**
 * Set the other scheme: with the switch where the page has one, and by setting `data-theme`
 * where it has none (the public pages follow the system only, but share the CSS).
 */
export async function override(page: Page, scheme: Scheme, hasSwitch: boolean): Promise<void> {
  if (scheme.override === undefined) {
    return;
  }
  if (hasSwitch) {
    const radio = schemeRadio(page, scheme.override === 'dark' ? 'Dark' : 'Light');
    // Asserted first, so a missing switch fails by name instead of as a click that times out.
    await expect(radio).toBeVisible();
    await radio.check();
  } else {
    await page.evaluate((value) => {
      document.documentElement.setAttribute('data-theme', value);
    }, scheme.override);
  }
  await expect(page.locator('html')).toHaveAttribute('data-theme', scheme.override);
}
