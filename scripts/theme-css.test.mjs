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
    ...['forest', 'teal', 'gold', 'danger'].map((tone) => [
      components,
      ['.cc-badge', `.cc-badge--${tone}`],
    ]),
    [components, ['.cc-card']],
    [components, ['.cc-card__header']],
    [components, ['.cc-scripture']],
    // The reference has no background of its own: it sits on the scripture's.
    [components, ['.cc-scripture', '.cc-scripture__reference']],
    [components, ['.cc-field__label']],
    [components, ['.cc-field__required']],
    [components, ['.cc-field__hint']],
    [components, ['.cc-field__control']],
    // The placeholder sits on the control's background.
    [components, ['.cc-field__control', '.cc-field__control::placeholder']],
    [components, ['.cc-field__error']],
    [components, ['.cc-scheme-switch']],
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
    'badge--danger',
    'card',
    'card--featured',
    'card__header',
    'card__title',
    'card__body',
    'scripture',
    'scripture__quote',
    'scripture__reference',
    'field',
    'field__label',
    'field__required',
    'field__hint',
    'field__control',
    'field__error',
    'scheme-switch',
    'scheme-switch__legend',
    'scheme-switch__options',
    'scheme-switch__option',
    'scheme-switch__radio',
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

test('what is in a card body is on a background it is approved for', () => {
  const { color } = JSON.parse(read('libby/tokens.json'));
  const { components } = sheets();
  assert.equal(styleOf(components, '.cc-card').get('background'), 'var(--theme-surface-raised)');
  for (const selector of ['.cc-card--featured', '.cc-card__body']) {
    assert.ok(!styleOf(components, selector).has('background'), `${selector} keeps it`);
  }
  // Links, outlined and ghost buttons, and the focus ring around any of them.
  for (const name of ['text', 'link', 'link-hover', 'secondary-text', 'focus']) {
    assert.ok(color[name].on.includes('surface-raised'), `${name} on surface-raised is approved`);
  }
});

test('what shows a card or scripture besides its background is there', () => {
  const { components } = sheets();
  const card = styleOf(components, '.cc-card');
  // Cards are barely lighter than the page, so the line and the shadow set them apart.
  assert.equal(card.get('border'), '1px solid var(--theme-border)');
  assert.equal(card.get('box-shadow'), 'var(--theme-shadow-soft-sm)');
  assert.deepEqual(Object.fromEntries(styleOf(components, '.cc-card--featured')), {
    'border-top': '4px solid var(--theme-accent)',
    'box-shadow': 'var(--theme-shadow-soft-md)',
  });
  // What is inside gives up the 3px the rule takes, so a featured card is no taller than others.
  for (const [part, space] of [
    ['.cc-card__header', 'var(--theme-space-4)'],
    ['.cc-card__body:first-child', 'var(--theme-space-6)'],
  ]) {
    const style = styleOf(components, `.cc-card--featured > ${part}`);
    assert.equal(style.get('padding-block-start'), `calc(${space} - 3px)`, part);
  }
  // The featured rule overrides the card's only if it comes after it.
  const position = (selector) => components.findIndex((rule) => rule.selectors.includes(selector));
  assert.ok(position('.cc-card--featured') > position('.cc-card'));
  assert.equal(
    styleOf(components, '.cc-scripture').get('border-inline-start'),
    '4px solid var(--theme-accent)',
  );
  // A long word wraps, also in a grid or flex row, and short words are never split to make room.
  for (const selector of ['.cc-card', '.cc-scripture']) {
    const style = styleOf(components, selector);
    assert.equal(style.get('overflow-wrap'), 'break-word');
    assert.equal(style.get('min-width'), '0');
  }
  assert.equal(card.get('border-radius'), 'var(--theme-radius-2xl)');
  assert.equal(styleOf(components, '.cc-scripture').get('background'), 'var(--theme-scripture-bg)');
  // No margins of the browser's own on the title or the quotation, and none around the body.
  for (const selector of ['.cc-card__title', '.cc-scripture__quote']) {
    assert.equal(styleOf(components, selector).get('margin'), '0');
  }
  assert.equal(styleOf(components, '.cc-card__body > :first-child').get('margin-top'), '0');
  assert.equal(styleOf(components, '.cc-card__body > :last-child').get('margin-bottom'), '0');
  // One title size at every heading level, and space around the body.
  const title = styleOf(components, '.cc-card__title');
  assert.equal(title.get('font-family'), 'var(--theme-font-display)');
  assert.equal(title.get('font-size'), 'var(--theme-text-xl)');
  assert.equal(styleOf(components, '.cc-card__body').get('padding'), 'var(--theme-space-6)');
  // The band follows the card's top corners.
  const header = styleOf(components, '.cc-card__header');
  // Its corners are the inside of the card's border, so no sliver of card shows between them.
  const inner = 'calc(var(--theme-radius-2xl) - 1px)';
  assert.equal(header.get('border-radius'), `${inner} ${inner} 0 0`);
  const featured = styleOf(components, '.cc-card--featured > .cc-card__header');
  for (const corner of ['border-start-start-radius', 'border-start-end-radius']) {
    assert.equal(featured.get(corner), `${inner} calc(var(--theme-radius-2xl) - 4px)`, corner);
  }
  // A scaled display can leave a seam between the gold rule and the band; this closes it.
  assert.equal(featured.get('box-shadow'), '0 -1px 0 0 var(--theme-accent)');
  assert.equal(
    styleOf(components, '.cc-scripture__reference').get('color'),
    'var(--theme-accent-text)',
  );
  // Both lines: a browser that can't read the second still draws the dash.
  assert.match(read('css/components.css'), /content: '— ';\s+content: '— ' \/ '';/);
  // Forced-colors mode drops the band's color and draws this border under the title.
  assert.equal(
    styleOf(components, '.cc-card__header').get('border-block-end'),
    '1px solid transparent',
  );
  const quote = styleOf(components, '.cc-scripture__quote');
  assert.equal(quote.get('font-family'), 'var(--theme-font-body)');
  assert.equal(quote.get('font-style'), 'italic');
  // The line breaks of poetry.
  assert.equal(quote.get('white-space'), 'pre-line');
});

test('a form field can be seen, and shows its state besides by color', () => {
  const { color } = JSON.parse(read('libby/tokens.json'));
  const { components } = sheets();
  const control = styleOf(components, '.cc-field__control');
  assert.equal(control.get('border'), '1px solid var(--theme-border-control)');
  assert.equal(control.get('background'), 'var(--theme-surface-raised)');
  // The border and the error border need 3:1 against the control, the page and a card.
  for (const name of ['border-control', 'danger']) {
    for (const on of ['surface', 'surface-raised']) {
      assert.ok(color[name].on.includes(on), `${name} on ${on} is approved`);
    }
  }
  // In error: a thicker border, which moves nothing, besides the message's words.
  const invalid = styleOf(components, ".cc-field__control[aria-invalid='true']");
  assert.equal(invalid.get('border-color'), 'var(--theme-danger)');
  assert.equal(invalid.get('box-shadow'), 'inset 0 0 0 1px var(--theme-danger)');
  // Forced colors drop the shadow, so there the border is the thicker one, and the padding gives
  // up the same pixel.
  const forced =
    /@media \(forced-colors: active\) \{\s+\.cc-field__control\[aria-invalid='true'\] \{([^}]*)\}/.exec(
      read('css/components.css'),
    )?.[1];
  assert.match(forced ?? '', /border-width: 2px;/);
  assert.match(
    forced ?? '',
    /padding: calc\(var\(--theme-space-2\) - 1px\) calc\(var\(--theme-space-4\) - 1px\);/,
  );
  // As tall as an input, so a select lines up with one.
  assert.equal(
    control.get('min-height'),
    'calc(var(--theme-text-base-line-height) + 2 * var(--theme-space-2) + 2px)',
  );
  assert.equal(control.get('width'), '100%');
  // A label that isn't a block drops its bottom margin.
  assert.equal(styleOf(components, '.cc-field__label').get('display'), 'block');
  const disabled = styleOf(components, '.cc-field__control:disabled');
  assert.equal(disabled.get('opacity'), '0.5');
  assert.equal(disabled.get('cursor'), 'not-allowed');
  // Firefox fades placeholders, which would take them below their approved contrast.
  assert.equal(styleOf(components, '.cc-field__control::placeholder').get('opacity'), '1');
  // Below 1rem, iOS zooms the page when a field takes focus.
  assert.equal(control.get('font-size'), 'var(--theme-text-base)');
  // The error's paragraph is always there, so it takes no room while empty.
  assert.equal(styleOf(components, '.cc-field__error:empty').get('margin'), '0');
  // A hidden live region isn't announced, so nothing hides the message or its empty paragraph.
  for (const selector of ['.cc-field__error', '.cc-field__error:empty']) {
    const style = styleOf(components, selector);
    for (const property of ['display', 'visibility']) assert.ok(!style.has(property), selector);
  }
  // `display` would show a field that has the `hidden` attribute.
  const field = styleOf(components, '.cc-field');
  assert.ok(!field.has('display'));
  // A long word wraps on a narrow page.
  assert.equal(field.get('overflow-wrap'), 'break-word');
  assert.equal(field.get('min-width'), '0');
});

test('the chosen color scheme shows by its dot and a thicker edge, not by color alone', () => {
  const { components } = sheets();
  const chosen = styleOf(components, '.cc-scheme-switch__option:has(:checked)');
  assert.equal(chosen.get('border-color'), 'var(--theme-focus)');
  assert.equal(chosen.get('box-shadow'), 'inset 0 0 0 1px var(--theme-focus)');
  // The outline around each option, and the room that makes it an easy target.
  const option = styleOf(components, '.cc-scheme-switch__option');
  assert.equal(option.get('border'), '1px solid var(--theme-border-control)');
  assert.equal(option.get('padding'), 'var(--theme-space-1) var(--theme-space-3)');
  // The switch sits on the page, a card or a top bar, so its colors are approved on all three.
  const { color } = JSON.parse(read('libby/tokens.json'));
  for (const name of ['text', 'focus', 'border-control']) {
    for (const on of ['surface', 'surface-raised', 'topbar-bg']) {
      assert.ok(color[name].on.includes(on), `${name} on ${on}`);
    }
  }
  const radio = styleOf(components, '.cc-scheme-switch__radio');
  assert.equal(radio.get('accent-color'), 'var(--theme-focus)');
  // The browser's own radio button stays: its dot is the sign that survives forced colors.
  for (const property of ['appearance', 'opacity', 'position', 'display', 'visibility', 'width']) {
    assert.ok(!radio.has(property), property);
  }
  // Without the browser's frame and minimum width; `display` would show a `hidden` switch.
  const fieldset = styleOf(components, '.cc-scheme-switch');
  assert.equal(fieldset.get('border'), '0');
  assert.equal(fieldset.get('min-width'), '0');
  assert.ok(!fieldset.has('display'));
});

test('a link styled as a button, the focus ring and `hidden` keep working', () => {
  const { components } = sheets();
  assert.equal(styleOf(components, '.cc-button').get('text-decoration'), 'none');
  for (const selector of ['.cc-button[hidden]', '.cc-badge[hidden]']) {
    assert.equal(styleOf(components, selector).get('display'), 'none');
  }
  // base.css draws the focus ring; a component must not take it away, or clip it.
  for (const rule of components) {
    for (const property of rule.declarations.keys()) {
      assert.doesNotMatch(property, /^(outline|overflow(-(x|y|block|inline))?$|clip|contain$)/);
    }
  }
});
