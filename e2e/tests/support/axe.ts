// axe.ts — run axe on the page as it is now, with the rules this project holds itself to.
// Why: WCAG 2.0 to 2.2, levels A and AA, plus axe's landmark and region rules, with no
// violations and no color pair axe couldn't decide on (phase-2.md §6.7, G14), except the ✓ and ✕
// status marks, which are checked separately.
// How it connects: used by accessibility.spec.ts, on a page that has finished rendering.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// axe's "best-practice" rules about landmarks, added to the WCAG rules by name.
const LANDMARK_RULES = [
  'landmark-banner-is-top-level',
  'landmark-contentinfo-is-top-level',
  'landmark-main-is-top-level',
  'landmark-no-duplicate-banner',
  'landmark-no-duplicate-contentinfo',
  'landmark-no-duplicate-main',
  'landmark-one-main',
  'landmark-unique',
  'region',
];

type Results = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'];

/**
 * The status marks (✓ ! ✕), hidden from screen readers, that are not drawn like the words beside
 * them. axe can't judge these symbols (✓ and ✕ are "undecided" in any color) and skips "!", so
 * each must have its words' color and no background of its own: axe does judge the words.
 */
async function marksNotLikeTheirWords(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('[aria-hidden="true"]')]
      .filter((mark) => /^[✓!✕]$/.test(mark.textContent.trim()))
      .filter((mark) => {
        const words = mark.parentElement;
        const own = getComputedStyle(mark);
        return (
          words === null ||
          words.textContent.trim() === mark.textContent.trim() ||
          own.color !== getComputedStyle(words).color ||
          own.backgroundColor !== 'rgba(0, 0, 0, 0)'
        );
      })
      .map((mark) => mark.outerHTML),
  );
}

/** The one exception to "undecided fails": a ✓ or ✕ mark, checked as above instead. */
async function isStatusMark(page: Page, selector: string): Promise<boolean> {
  return page
    .locator(selector)
    .evaluate(
      (element) =>
        element.getAttribute('aria-hidden') === 'true' && /^[✓✕]$/.test(element.textContent.trim()),
    );
}

/** One line per element, so a failure says which rule and where. */
function lines(results: Results): string[] {
  return results.flatMap((result) =>
    result.nodes.map((node) => `${result.id}: ${node.target.join(' ')}`),
  );
}

export async function expectNoAxeProblems(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .options({
      runOnly: { type: 'tag', values: WCAG_TAGS },
      rules: Object.fromEntries(LANDMARK_RULES.map((id) => [id, { enabled: true }])),
    })
    .analyze();

  // Proof the two kinds of rule really ran: an ignored option would otherwise pass quietly.
  const ran = [...results.passes, ...results.violations, ...results.incomplete].map((r) => r.id);
  expect(ran).toContain('color-contrast');
  expect(ran).toContain('region');

  expect(lines(results.violations)).toEqual([]);
  // "Incomplete" means axe couldn't decide; for contrast that counts as a failure here.
  const undecided: string[] = [];
  for (const result of results.incomplete.filter((r) => r.id === 'color-contrast')) {
    for (const node of result.nodes) {
      const selector = node.target.join(' ');
      if (!(await isStatusMark(page, selector))) {
        undecided.push(`${result.id}: ${selector}`);
      }
    }
  }
  expect(undecided).toEqual([]);
  expect(await marksNotLikeTheirWords(page)).toEqual([]);
}
