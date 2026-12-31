// focus.ts — walk a page's Tab order and read each focused element's focus ring.
// Why: axe checks neither focus indicators nor whether a focused element is hidden under
// something (phase-2.md §6.7; WCAG 2.4.7, 2.4.11 and 1.4.11), so the tests look themselves.
// How it connects: used by accessibility.spec.ts, which passes the `focus` token's color
// (tokens.ts), so a page without the theme fails.
import { expect, type Page } from '@playwright/test';

export interface Stop {
  /** What a failure message shows: the element and its text or label. */
  readonly element: string;
  /** `a`, `button`, `select`, `textarea`, or an input's type such as `radio`. */
  readonly kind: string;
  readonly style: string;
  readonly width: number;
  readonly offset: string;
  readonly color: string;
}

/** Press Tab until the focus comes round again, noting each element's outline on the way. */
export async function tabOrder(page: Page, limit: number): Promise<Stop[]> {
  const stops: Stop[] = [];
  for (let presses = 0; presses < limit; presses += 1) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const element = document.activeElement;
      if (!(element instanceof HTMLElement) || element === document.body) {
        return null;
      }
      if (element.dataset['e2eSeen'] !== undefined) {
        return 'seen';
      }
      element.dataset['e2eSeen'] = '';
      const tag = element.tagName.toLowerCase();
      const label =
        element.textContent.trim() ||
        ('labels' in element ? (element as HTMLInputElement).labels?.[0]?.textContent : null) ||
        '';
      const computed = getComputedStyle(element);
      return {
        element: `${tag} "${label.trim().slice(0, 40)}"`,
        kind: element instanceof HTMLInputElement ? element.type : tag,
        style: computed.outlineStyle,
        width: Number.parseFloat(computed.outlineWidth),
        offset: computed.outlineOffset,
        color: computed.outlineColor,
      };
    });
    // Past the last element the focus leaves the page for a moment, then starts at the top.
    if (stop === 'seen') {
      return stops;
    }
    if (stop !== null) {
      stops.push(stop);
    }
  }
  throw new Error('The Tab order never came round again.');
}

/** How many Tab stops the page has: what is focusable and shown, a radio group counting once. */
export async function focusableCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const groups = new Set<string>();
    return [
      ...document.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, summary, [tabindex]',
      ),
    ].filter((element) => {
      if (
        element.tabIndex < 0 ||
        element.matches(':disabled') ||
        !element.checkVisibility({ visibilityProperty: true })
      ) {
        return false;
      }
      if (element instanceof HTMLInputElement && element.type === 'radio') {
        const first = !groups.has(element.name);
        groups.add(element.name);
        return first;
      }
      return true;
    }).length;
  });
}

/** Every Tab stop, with a ring at least 2px wide, solid, 2px out, in the focus token's color. */
export async function expectFocusRings(page: Page, color: string): Promise<Stop[]> {
  const expected = await focusableCount(page);
  // Twice round is more than enough; a focus that never comes back fails instead of looping.
  const stops = await tabOrder(page, 2 * expected + 10);
  // A difference means Tab reached something uncounted (a scrolling box without tabindex="0")
  // or missed something (a focus trap).
  const visited = stops.map((stop) => stop.element).join(', ');
  expect(stops.length, `Tab stops: ${visited}`).toBe(expected);
  const wrong = stops.filter(
    (stop) =>
      stop.style !== 'solid' || stop.width < 2 || stop.offset !== '2px' || stop.color !== color,
  );
  expect(wrong).toEqual([]);
  return stops;
}

/**
 * Put each focusable element outside the top bar at the very top of the window, focus it, and
 * check that the browser scrolled it out from under the bar. "Under" means the bar is what is
 * drawn on top, so a link that appears over the bar is fine. A bar that scrolls away with the
 * page can hide nothing.
 */
export async function expectNothingUnderTopBar(page: Page): Promise<void> {
  await expect(page.getByRole('banner')).toBeVisible();
  const result = await page.evaluate(() => {
    const header = document.querySelector('header');
    if (!header?.parentElement) {
      return null;
    }
    // Room below the page, so that even its last element can be scrolled to the top. It goes
    // on the bar's own parent: a sticky bar never leaves its parent.
    header.parentElement.style.paddingBottom = '100vh';
    const targets = [
      ...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea'),
    ].filter(
      (element) =>
        !header.contains(element) && element.checkVisibility({ visibilityProperty: true }),
    );
    const under = (element: Element): boolean => {
      const own = element.getBoundingClientRect();
      const bar = header.getBoundingClientRect();
      const left = Math.max(own.left, bar.left);
      const right = Math.min(own.right, bar.right);
      const top = Math.max(own.top, bar.top);
      const bottom = Math.min(own.bottom, bar.bottom);
      if (right - left < 1 || bottom - top < 1) {
        return false;
      }
      return header.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2));
    };
    // Only the page's own content proves the check ran: a skip link that's hidden at the top
    // left already overlaps the bar without anything having scrolled.
    const content = targets.filter((element) => element.closest('main'));
    let placedUnder = 0;
    const hidden: string[] = [];
    for (const element of targets) {
      (document.activeElement as HTMLElement | null)?.blur();
      window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY);
      placedUnder += content.includes(element) && under(element) ? 1 : 0;
      element.focus();
      if (under(element)) {
        hidden.push(`${element.tagName.toLowerCase()} "${element.textContent.trim()}"`);
      }
    }
    window.scrollTo(0, window.innerHeight);
    const stays = header.getBoundingClientRect().bottom > 0;
    return { stays, placedUnder, content: content.length, hidden };
  });
  expect(result?.content).toBeGreaterThan(0);
  // A bar that stays on screen must really have had all of the content put under it, or nothing
  // is proved (content that scrolls in a box of its own never is).
  if (result?.stays) {
    expect(result.placedUnder).toBe(result.content);
  }
  expect(result?.hidden).toEqual([]);
}
