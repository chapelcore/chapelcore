// design-tokens.test.ts — every color token and font of the theme has its own rule on the design
// page.
// Why: phase-2.md §7: a token added to tokens.json without a swatch must fail a test. The page's
// rows come from tokens.json, so a new token gets a row by itself, but its color can't be chosen
// in code (check-colors refuses that): it needs a rule written in the page.
// How it connects: reads app/pages/design.vue as text and the theme's tokens.json. What the page
// renders is checked by test/nuxt/design-page.test.ts.
import { readFileSync } from 'node:fs';
import tokens from '@chapelcore/theme/libby/tokens.json';
import { describe, expect, it } from 'vitest';

const page = readFileSync(new URL('../../app/pages/design.vue', import.meta.url), 'utf8');

/** The property a token's sample is drawn with, by the token's role. */
const PROPERTY = new Map([
  ['background', 'background'],
  ['text', 'color'],
  ['ui', 'border-color'],
  ['decorative', 'border-color'],
]);

/** The page's rules `.<prefix><name> { <property>: var(--theme-<token>); }`, by name. */
function rulesFor(prefix: string): Map<string, string> {
  const rule = new RegExp(
    String.raw`\.${prefix}([\w-]+)\s*\{\s*([\w-]+)\s*:\s*var\(--theme-([\w-]+)\);\s*\}`,
    'g',
  );
  return new Map(
    [...page.matchAll(rule)].map(([, name = '', property = '', token = '']) => [
      name,
      `${property} ${token}`,
    ]),
  );
}

describe('the design page has a rule', () => {
  it('for each color token, in the property its role takes', () => {
    const wanted = new Map(
      Object.entries(tokens.color).map(([name, token]) => [
        name,
        `${PROPERTY.get(token.role) ?? token.role} ${name}`,
      ]),
    );
    expect(rulesFor('design-token--')).toEqual(wanted);
  });

  it('for each font', () => {
    const wanted = new Map(
      Object.keys(tokens.font).map((name) => [name, `font-family font-${name}`]),
    );
    expect(rulesFor('design-font--')).toEqual(wanted);
  });
});
