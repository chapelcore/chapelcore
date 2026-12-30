// theme-css.test.mjs — the theme's hand-written stylesheets.
// Why: phase-2.md §6.1 and §6.2: check-colors keeps each token in its kind of property, but it
// can't tell that a text token sits on a background it was approved for, or that a rule the pages
// rely on (underlined links, the focus ring, the disabled look) is still there.
// How it connects: run by `pnpm test:scripts`; reads libs/shared/theme/css/*.css and the approved
// pairs (each token's `on` list) in libby/tokens.json.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const theme = new URL('../libs/shared/theme/', import.meta.url);
const read = (path) => readFileSync(new URL(path, theme), 'utf8');

/** A hover rule's guard: it says when the rule applies, so it is left out of the rule's name. */
const ENABLED_ONLY = ":where(:not(:disabled, [aria-disabled='true']))";

/** The rules of a stylesheet, as { written, selectors, declarations }; @media is left out. */
function rules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, prelude, body]) => {
    const written = prelude
      .replaceAll(ENABLED_ONLY, ':where(enabled)')
      .split(/,(?![^(]*\))/)
      .map((selector) => selector.trim());
    return {
      written,
      selectors: written.map((selector) => selector.replace(':where(enabled)', '')),
      declarations: new Map(
        body
          .split(';')
          .filter((line) => line.includes(':'))
          .map((line) => {
            const colon = line.indexOf(':');
            return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
          }),
      ),
    };
  });
}

/** What the rules naming `selectors` set, later rules winning; each selector must have a rule. */
function styleOf(sheet, ...selectors) {
  for (const selector of selectors) {
    assert.ok(
      sheet.some((rule) => rule.selectors.includes(selector)),
      `${selector} has a rule`,
    );
  }
  const style = new Map();
  for (const rule of sheet) {
    if (rule.selectors.some((selector) => selectors.includes(selector))) {
      for (const [property, value] of rule.declarations) style.set(property, value);
    }
  }
  return style;
}

const token = (value) => /^var\(--theme-([a-z0-9-]+)\)$/.exec(value ?? '')?.[1];
const sheets = () => ({
  base: rules(read('css/base.css')),
  components: rules(read('css/components.css')),
});

test('the package exports both stylesheets', () => {
  const { exports } = JSON.parse(read('package.json'));
  for (const name of ['./css/base.css', './css/components.css']) {
    assert.equal(exports[name], name);
    assert.ok(existsSync(fileURLToPath(new URL(name, theme))), `${name} exists`);
  }
});

test('base.css underlines links, keeps focus visible and pads scrolling for the top bar', () => {
  const { base } = sheets();
  assert.equal(styleOf(base, ':where(a)').get('text-decoration-line'), 'underline');
  const focus = styleOf(base, ':where(:focus-visible)');
  assert.equal(focus.get('outline'), '2px solid var(--theme-focus)');
  assert.equal(focus.get('outline-offset'), '2px');
  assert.equal(styleOf(base, ':where(html)').get('scroll-padding-top'), 'var(--theme-space-16)');
  // A heading with no size of its own would get the browser's, which is smaller than body text.
  for (const level of [1, 2, 3, 4, 5, 6]) {
    const sized = base.some(
      (rule) =>
        rule.declarations.has('font-size') &&
        rule.selectors.some((selector) => new RegExp(`\\bh${level}\\b`).test(selector)),
    );
    assert.ok(sized, `h${level} has a size`);
  }
  // Hovering a link keeps its underline.
  const hover = styleOf(base, ':where(a:hover)');
  assert.ok(!hover.has('text-decoration') && !hover.has('text-decoration-line'));
});

test('every color in the stylesheets sits on a background it is approved for', () => {
  const { color } = JSON.parse(read('libby/tokens.json'));
  const { base, components } = sheets();
  const button = (variant, ...states) => [
    '.cc-button',
    `.cc-button--${variant}`,
    ...states.map((state) => `.cc-button--${variant}:${state}`),
  ];
  const states = [
    [base, [':where(body)']],
    [base, [':where(a)']],
    [base, [':where(a)', ':where(a:hover)']],
    [base, ['::selection']],
    ...['primary', 'secondary', 'ghost'].flatMap((variant) => [
      [components, button(variant)],
      [components, button(variant, 'hover')],
    ]),
    ...['forest', 'teal', 'gold'].map((tone) => [components, ['.cc-badge', `.cc-badge--${tone}`]]),
  ];
  for (const [sheet, selectors] of states) {
    const style = styleOf(sheet, ...selectors);
    const name = selectors.at(-1);
    const foreground = token(style.get('color'));
    assert.ok(foreground, `${name} has a text color token`);
    const background = token(style.get('background'));
    // With no background of its own, it sits on the page or on a raised surface.
    for (const on of background ? [background] : ['surface', 'surface-raised']) {
      assert.ok(color[foreground].on.includes(on), `${name}: ${foreground} on ${on} is approved`);
    }
  }

  // No rule that sets a color is left out of the list above.
  const listed = new Set(states.flatMap(([, selectors]) => selectors));
  for (const rule of [...base, ...components]) {
    assert.ok(!rule.declarations.has('background-color'), 'write `background`, which is checked');
    if (rule.declarations.has('color') || rule.declarations.has('background')) {
      for (const selector of rule.selectors)
        assert.ok(listed.has(selector), `${selector} is listed`);
    }
  }
});

test('every class of the components is styled', () => {
  const { components } = sheets();
  for (const name of [
    'container',
    'section',
    'button',
    'button--primary',
    'button--secondary',
    'button--ghost',
    'badge',
    'badge--forest',
    'badge--teal',
    'badge--gold',
  ]) {
    assert.ok(styleOf(components, `.cc-${name}`).size > 0, `.cc-${name} has a rule`);
  }
});

test('a disabled button or link looks disabled and does not react to the pointer', () => {
  const { components } = sheets();
  for (const selector of ['.cc-button:disabled', ".cc-button[aria-disabled='true']"]) {
    const style = styleOf(components, selector);
    assert.equal(style.get('opacity'), '0.5');
    assert.equal(style.get('cursor'), 'not-allowed');
  }
  const hovers = components
    .flatMap((rule) => rule.written)
    .filter((selector) => selector.includes(':hover'));
  for (const selector of hovers) {
    assert.ok(selector.endsWith(':where(enabled)'), `${selector} applies only when enabled`);
  }
});

test('what shows a button or badge besides its color is there', () => {
  const { components } = sheets();
  // The outlined button's outline: a text token, so it meets the contrast its label does.
  assert.equal(
    styleOf(components, '.cc-button--secondary').get('border-color'),
    'var(--theme-secondary-text)',
  );
  // A ghost button's hover background is the page's own color.
  assert.equal(styleOf(components, '.cc-button--ghost:hover').get('text-decoration'), 'underline');
  // Forced-colors mode drops backgrounds and draws these borders.
  assert.equal(styleOf(components, '.cc-button').get('border'), '1.5px solid transparent');
  assert.equal(styleOf(components, '.cc-badge').get('border'), '1px solid transparent');
});

test('a link styled as a button, the focus ring and `hidden` keep working', () => {
  const { components } = sheets();
  assert.equal(styleOf(components, '.cc-button').get('text-decoration'), 'none');
  for (const selector of ['.cc-button[hidden]', '.cc-badge[hidden]']) {
    assert.equal(styleOf(components, selector).get('display'), 'none');
  }
  // base.css draws the focus ring; a component must not take it away.
  for (const rule of components) {
    for (const property of rule.declarations.keys()) assert.doesNotMatch(property, /^outline/);
  }
});
