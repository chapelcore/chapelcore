// check-colors.test.mjs — unit tests for scripts/check-colors.mjs.
// Why: the contrast gate checks token pairs; this check keeps every color in the apps and the
// component library a theme token, used in a property that takes its role (phase-2.md §6.2).
// A check that misses a color or a misplaced token would let an unreadable one through, so it is
// tested itself.
// How it connects: run with Node's built-in test runner (`pnpm test:scripts`) in the CI
// `test-js` job; the check runs over the repository in the `contrast` job. Most tests use the
// small token list below; one reads the real Libby theme.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  accepts,
  checkColors,
  isChecked,
  loadThemes,
  tokenKinds,
  tokenProblem,
} from './check-colors.mjs';

/** A few tokens of each kind, as tokenKinds() returns them. */
const TOKENS = new Map([
  ['--theme-text', 'text'],
  ['--theme-link', 'text'],
  ['--theme-focus', 'ui'],
  ['--theme-border-control', 'ui'],
  ['--theme-accent', 'decorative'],
  ['--theme-border', 'decorative'],
  ['--theme-surface', 'background'],
  ['--theme-primary', 'background'],
  ['--theme-shadow-soft', 'shadow'],
  ['--theme-text-sm', 'non-color'],
  ['--theme-space-4', 'non-color'],
  ['--theme-space-0-5', 'non-color'],
  ['--theme-radius-md', 'non-color'],
  ['--theme-font-body', 'non-color'],
]);

const lines = (...text) => text.join('\n');
const check = (text, file = 'a.css') => checkColors(text, file, TOKENS);
const count = (text, file = 'a.css') => check(text, file).length;
/** accepts() as a sorted list, so the order it returns them in doesn't matter. */
const kinds = (property) => {
  const result = accepts(property);
  return result === null ? null : [...result].sort();
};

// ── The rule: accepts() ─────────────────────────────────────────────────────

test('accepts: text properties take text tokens', () => {
  for (const property of [
    'color',
    'caret-color',
    'text-decoration',
    'text-decoration-color',
    'text-emphasis',
    'text-emphasis-color',
    '-webkit-text-fill-color',
    '-webkit-text-stroke',
    '-webkit-text-stroke-color',
  ]) {
    assert.deepEqual(kinds(property), ['text'], property);
  }
});

test('accepts: background and background-color take background tokens', () => {
  assert.deepEqual(kinds('background'), ['background']);
  assert.deepEqual(kinds('background-color'), ['background']);
});

test('accepts: borders, column rules, fill and stroke take text, ui or decorative tokens', () => {
  for (const side of [
    '',
    '-top',
    '-right',
    '-bottom',
    '-left',
    '-block',
    '-inline',
    '-block-start',
    '-block-end',
    '-inline-start',
    '-inline-end',
  ]) {
    assert.deepEqual(kinds(`border${side}`), ['decorative', 'text', 'ui'], `border${side}`);
    assert.deepEqual(kinds(`border${side}-color`), ['decorative', 'text', 'ui'], side);
  }
  for (const property of ['column-rule', 'column-rule-color', 'fill', 'stroke']) {
    assert.deepEqual(kinds(property), ['decorative', 'text', 'ui'], property);
  }
});

test('accepts: outlines take text or ui tokens, never decorative ones', () => {
  assert.deepEqual(kinds('outline'), ['text', 'ui']);
  assert.deepEqual(kinds('outline-color'), ['text', 'ui']);
});

test('accepts: box-shadow also takes shadow tokens; accent-color takes ui tokens', () => {
  assert.deepEqual(kinds('box-shadow'), ['decorative', 'shadow', 'text', 'ui']);
  assert.deepEqual(kinds('accent-color'), ['ui']);
});

test('accepts: text-shadow and the other color properties take no token', () => {
  for (const property of [
    'text-shadow',
    'stop-color',
    'flood-color',
    'lighting-color',
    'scrollbar-color',
  ]) {
    assert.deepEqual(kinds(property), [], property);
  }
});

test('accepts: properties that take no color return null', () => {
  for (const property of [
    'border-radius',
    'border-top-left-radius',
    'border-width',
    'border-top-width',
    'border-inline-start-style',
    'outline-width',
    'outline-offset',
    'column-rule-width',
    'background-image',
    'background-position',
    'background-size',
    'text-decoration-line',
    'text-decoration-thickness',
    'text-emphasis-style',
    '-webkit-text-stroke-width',
    'padding',
    'font-family',
    '--gap',
    '$gap',
  ]) {
    assert.equal(accepts(property), null, property);
  }
});

test('accepts: property names are matched in any case', () => {
  assert.deepEqual(kinds('COLOR'), ['text']);
  assert.deepEqual(kinds('Border-Top-Color'), ['decorative', 'text', 'ui']);
});

// ── The rule: tokenProblem() ────────────────────────────────────────────────

test('tokenProblem: a color token passes where its role is taken', () => {
  assert.equal(tokenProblem('color', '--theme-text', TOKENS), null);
  assert.equal(tokenProblem('background', '--theme-surface', TOKENS), null);
  assert.equal(tokenProblem('border-color', '--theme-accent', TOKENS), null);
  assert.equal(tokenProblem('border-inline-start', '--theme-text', TOKENS), null);
  assert.equal(tokenProblem('outline', '--theme-focus', TOKENS), null);
  assert.equal(tokenProblem('fill', '--theme-accent', TOKENS), null);
  assert.equal(tokenProblem('box-shadow', '--theme-focus', TOKENS), null);
  assert.equal(tokenProblem('accent-color', '--theme-border-control', TOKENS), null);
});

test('tokenProblem: a color token fails elsewhere, naming its role and what the property takes', () => {
  assert.equal(
    tokenProblem('color', '--theme-accent', TOKENS),
    '"--theme-accent" is a decorative token; color takes text tokens',
  );
  assert.equal(
    tokenProblem('border', '--theme-surface', TOKENS),
    '"--theme-surface" is a background token; border takes text, ui or decorative tokens',
  );
  assert.match(
    tokenProblem('background-color', '--theme-text', TOKENS),
    /is a text token; background-color takes background tokens/,
  );
  assert.match(tokenProblem('stroke', '--theme-primary', TOKENS), /is a background token/);
  assert.match(
    tokenProblem('outline', '--theme-accent', TOKENS),
    /is a decorative token; outline takes text or ui tokens/,
  );
  assert.match(
    tokenProblem('accent-color', '--theme-text', TOKENS),
    /accent-color takes ui tokens/,
  );
});

test('tokenProblem: a color token fails where the property takes no token', () => {
  for (const property of ['stop-color', 'text-shadow', 'border-radius', '--x']) {
    assert.match(
      tokenProblem(property, '--theme-text', TOKENS),
      new RegExp(`is a text token; ${property} takes no color token`),
      property,
    );
  }
});

test('tokenProblem: a shadow token passes only in box-shadow', () => {
  assert.equal(tokenProblem('box-shadow', '--theme-shadow-soft', TOKENS), null);
  assert.match(tokenProblem('text-shadow', '--theme-shadow-soft', TOKENS), /is a shadow token/);
  assert.match(tokenProblem('color', '--theme-shadow-soft', TOKENS), /is a shadow token/);
});

test('tokenProblem: a non-color token fails only where the property holds nothing but a color', () => {
  for (const property of ['color', 'border-color', 'outline-color', 'fill', 'stroke']) {
    assert.match(
      tokenProblem(property, '--theme-text-sm', TOKENS),
      /is not a color; .* takes only a color/,
      property,
    );
  }
  for (const property of [
    'box-shadow',
    'border',
    'outline',
    'background',
    '-webkit-text-stroke',
    'padding',
    '--gap',
  ]) {
    assert.equal(tokenProblem(property, '--theme-space-0-5', TOKENS), null, property);
  }
});

test('tokenProblem: an unknown custom property passes only where the property takes no color', () => {
  assert.match(tokenProblem('color', '--brand', TOKENS), /"--brand" is not a theme token/);
  assert.match(tokenProblem('stop-color', '--brand', TOKENS), /is not a theme token/);
  assert.match(tokenProblem('text-shadow', '--glow', TOKENS), /is not a theme token/);
  assert.equal(tokenProblem('border-radius', '--r', TOKENS), null);
  assert.equal(tokenProblem('--x', '--y', TOKENS), null);
});

test('tokenProblem: a --theme- name that is not a token fails everywhere', () => {
  // Misspelled, or declared by some themes but not all (tokenKinds leaves those out).
  assert.match(tokenProblem('color', '--theme-txet', TOKENS), /not declared by every theme/);
  assert.match(tokenProblem('padding', '--theme-spcae-4', TOKENS), /not declared by every theme/);
});

test('tokenProblem: --chapelcore- names are left to the brand rule', () => {
  assert.equal(tokenProblem('color', '--chapelcore-text', TOKENS), null);
  assert.equal(tokenProblem('font-family', '--chapelcore-font-ui', TOKENS), null);
});

// ── Tokens ──────────────────────────────────────────────────────────────────

const theme = (name, colors, css) => ({
  name,
  tokens: {
    prefix: 'theme',
    color: Object.fromEntries(colors.map(([key, role]) => [key, { role }])),
    shadow: { soft: '0 1px 2px #0002' },
  },
  css,
});
const CSS =
  ':root { --theme-text: #000; --theme-surface: #fff; --theme-shadow-soft: 0 1px 2px #0002;' +
  ' --theme-space-4: 1rem; --theme-text-sm: 0.875rem; }';

test('tokenKinds: color tokens get their role; shadows and the other names their kind', () => {
  const kindsOf = tokenKinds([
    theme(
      'one',
      [
        ['text', 'text'],
        ['surface', 'background'],
      ],
      CSS,
    ),
  ]);
  assert.equal(kindsOf.get('--theme-text'), 'text');
  assert.equal(kindsOf.get('--theme-surface'), 'background');
  assert.equal(kindsOf.get('--theme-shadow-soft'), 'shadow');
  assert.equal(kindsOf.get('--theme-space-4'), 'non-color');
  assert.equal(kindsOf.get('--theme-text-sm'), 'non-color');
  assert.equal(kindsOf.get('--theme-spcae-4'), undefined);
});

test('tokenKinds: a name only some themes declare is not a token', () => {
  const colors = [
    ['text', 'text'],
    ['surface', 'background'],
  ];
  const kindsOf = tokenKinds([
    theme('one', [...colors, ['link', 'text']], `${CSS} :root { --theme-link: #00f; }`),
    theme('two', colors, CSS.replace(' --theme-space-4: 1rem;', '')),
  ]);
  assert.equal(kindsOf.get('--theme-space-4'), undefined);
  assert.equal(kindsOf.get('--theme-link'), undefined);
  assert.equal(kindsOf.get('--theme-text'), 'text');
  assert.match(tokenProblem('padding', '--theme-space-4', kindsOf), /not declared by every theme/);
});

test('tokenKinds: two themes that give a token different roles stop the check', () => {
  assert.throws(
    () =>
      tokenKinds([
        theme(
          'one',
          [
            ['text', 'text'],
            ['surface', 'background'],
          ],
          CSS,
        ),
        theme(
          'two',
          [
            ['text', 'ui'],
            ['surface', 'background'],
          ],
          CSS,
        ),
      ]),
    /--theme-text.*one.*two/s,
  );
});

test('the real Libby theme: color takes text, so accent fails and text passes', () => {
  const read = (file) =>
    readFileSync(new URL(`../libs/shared/theme/libby/${file}`, import.meta.url), 'utf8');
  const libby = tokenKinds([
    { name: 'libby', tokens: JSON.parse(read('tokens.json')), css: read('tokens.css') },
  ]);
  const sfc = (value) =>
    lines('<template><p>Hi</p></template>', '<style>', `p { color: ${value}; }`, '</style>');
  const file = 'apps/web/nuxt/app/pages/index.vue';
  assert.equal(checkColors(sfc('#2d6a4f'), file, libby).length, 1);
  assert.equal(checkColors(sfc('var(--theme-accent)'), file, libby).length, 1);
  assert.deepEqual(checkColors(sfc('var(--theme-text)'), file, libby), []);
});

// ── Every way a token gets in ───────────────────────────────────────────────

test('tokens are checked in every place a style can be written', () => {
  const sfc = lines(
    '<script setup lang="ts">',
    "const a = { color: 'var(--theme-accent)' };",
    "const b = { '--x': 'var(--theme-accent)' };",
    "el.style.color = 'var(--theme-accent)';",
    "el.style.setProperty('background', 'var(--theme-text)');",
    '</script>',
    '<template>',
    '  <p style="color: var(--theme-accent)">a</p>',
    `  <p :style="{ color: 'var(--theme-accent)' }">b</p>`,
    `  <p v-bind="{ style: 'color: var(--theme-accent)' }">c</p>`,
    '  <svg><path fill="var(--theme-surface)" /></svg>',
    '  <span color="var(--theme-accent)">d</span>',
    '  <svg><stop stop-color="var(--theme-text)" /></svg>',
    '  <table><tr><td bgcolor="var(--theme-text)">e</td></tr></table>',
    '</template>',
    '<style>',
    'p { color: var(--theme-text, var(--theme-accent)); }',
    '</style>',
  );
  const expected = [
    [2, /decorative token; color takes text/], // a style object in a script
    [3, /decorative token; --x takes no color token/], // a custom property key
    [4, /decorative token; color takes text/], // el.style.color =
    [5, /text token; background takes background/], // setProperty()
    [8, /decorative token; color takes text/], // a style attribute
    [9, /decorative token; color takes text/], // a :style binding
    [10, /decorative token; color takes text/], // CSS in a string under style:
    [11, /background token; fill takes/], // the fill attribute
    [12, /decorative token; color takes text/], // the color attribute
    [13, /text token; stop-color takes no color token/], // the stop-color attribute
    [14, /text token; background takes background/], // bgcolor, read as background
    [17, /decorative token; color takes text/], // a var() fallback
  ];
  const problems = check(sfc, 'x.vue');
  assert.equal(problems.length, expected.length, problems.join('\n'));
  expected.forEach(([line, pattern], i) => {
    assert.match(problems[i], new RegExp(`^x\\.vue:${line}: .*${pattern.source}`));
  });
});

test('the same tokens pass where their role is taken, in each of those places', () => {
  const sfc = lines(
    '<script setup lang="ts">',
    "const a = { color: 'var(--theme-text)', borderColor: 'var(--theme-accent)' };",
    "el.style.backgroundColor = 'var(--theme-surface)';",
    '</script>',
    '<template>',
    '  <p style="color: var(--theme-text); background: var(--theme-surface)">a</p>',
    `  <p :style="{ outlineColor: 'var(--theme-focus)' }">b</p>`,
    '  <svg><path fill="var(--theme-text)" stroke="var(--theme-accent)" /></svg>',
    '</template>',
    '<style>',
    'hr { border-top: 1px solid var(--theme-accent); }',
    'div { box-shadow: var(--theme-shadow-soft), 0 0 0 var(--theme-space-0-5) var(--theme-focus); }',
    'div { border-radius: var(--theme-radius-md); padding: var(--theme-space-4); }',
    'p { font-family: var(--theme-font-body); color: var(--theme-link); }',
    '</style>',
  );
  assert.deepEqual(check(sfc, 'x.vue'), []);
});

test('two properties on one line that misuse the same token are two problems', () => {
  assert.equal(count('p { color: var(--theme-accent); caret-color: var(--theme-accent); }'), 2);
});

test('a non-color or unknown token in a color property fails; a misspelled one fails anywhere', () => {
  assert.equal(count('p { color: var(--theme-text-sm); }'), 1);
  assert.equal(count('p { color: var(--brand); }'), 1);
  assert.equal(count('p { padding: var(--theme-spcae-4); }'), 1);
  assert.equal(count('p { border-radius: var(--r); }'), 0);
});

test('a component-local custom property cannot carry a color token', () => {
  const text = lines(
    '.btn { background: var(--btn-bg); }',
    '.btn-primary { --btn-bg: var(--theme-primary); }',
    '.gap { --gap: var(--theme-space-4); }',
  );
  const problems = check(text);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /^a\.css:1: .*--btn-bg/);
  assert.match(problems[1], /^a\.css:2: .*--theme-primary/);
});

// ── Declaring theme and brand properties ────────────────────────────────────

test('declaring a --theme- property fails, in CSS and from code', () => {
  assert.equal(count('.x { --theme-text: inherit; }'), 1);
  const sfc = lines(
    '<template>',
    `  <p :style="{ '--theme-link': 'inherit' }">a</p>`,
    '</template>',
  );
  const problems = check(sfc, 'x.vue');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /--theme-link/);
});

test('declaring a --chapelcore- property fails, even in the version badge', () => {
  // The badge may use the brand's properties, but only the brand kits declare them
  // (phase-2.md §6.2).
  const sfc = lines('<style>', '.badge { --chapelcore-text: inherit; }', '</style>');
  assert.equal(count(sfc, 'apps/admin/nuxt/app/components/VersionBadge.vue'), 1);
});

test('background: currentColor fails; currentColor elsewhere passes', () => {
  assert.equal(count('p { background: currentColor; }'), 1);
  assert.equal(count('p { background-color: currentcolor; }'), 1);
  assert.equal(
    count('p { color: currentColor; border: 1px solid currentColor; fill: currentColor; }'),
    0,
  );
});

// ── Brand tokens and the swatch sheet ───────────────────────────────────────

const BADGE = 'apps/admin/nuxt/app/components/VersionBadge.vue';

test('--chapelcore- names fail outside the version badge, wherever they appear', () => {
  assert.equal(count('p { color: var(--chapelcore-text); }', 'apps/web/nuxt/app/a.css'), 1);
  assert.equal(
    count('p { font-family: var(--chapelcore-font-ui); }', 'apps/web/nuxt/app/a.css'),
    1,
  );
  assert.equal(count("const name = '--chapelcore-text';", 'apps/web/nuxt/app/x.ts'), 1);
  assert.equal(count('/* uses --chapelcore-text */', 'apps/web/nuxt/app/a.css'), 1);
  const elsewhere = lines('<style>', '.b { color: var(--chapelcore-text); }', '</style>');
  assert.equal(count(elsewhere, 'libs/ts/vue/ui/src/VersionBadge.vue'), 1);
});

test('--chapelcore- names pass in the version badge, in any property', () => {
  const sfc = lines(
    '<template><span class="badge">0.2.0</span></template>',
    '<style>',
    '.badge {',
    '  color: var(--chapelcore-text);',
    '  background: var(--chapelcore-surface);',
    '  border: 1px solid var(--chapelcore-border);',
    '  font-family: var(--chapelcore-font-ui);',
    '}',
    '</style>',
  );
  assert.deepEqual(check(sfc, BADGE), []);
});

test('@chapelcore/ package imports are not brand tokens', () => {
  assert.equal(
    count("import { versionText } from '@chapelcore/core';", 'apps/web/nuxt/app/x.ts'),
    0,
  );
});

test('swatch classes and the swatch sheet fail outside the /design page', () => {
  const page = lines('<template>', '  <div class="cc-design-swatch-forest-500" />', '</template>');
  assert.equal(count(page, 'apps/web/nuxt/app/pages/index.vue'), 1);
  const config =
    "export default defineNuxtConfig({ css: ['@chapelcore/theme/libby/swatches.css'] });";
  assert.equal(count(config, 'apps/web/nuxt/nuxt.config.ts'), 1);
});

test('swatch classes and the swatch sheet pass in the /design page', () => {
  const page = lines(
    '<script setup lang="ts">',
    "import '@chapelcore/theme/libby/swatches.css';",
    '</script>',
    '<template>',
    '  <div class="cc-design-swatch-forest-500" />',
    '</template>',
  );
  assert.deepEqual(check(page, 'apps/web/nuxt/app/pages/design.vue'), []);
});

// ── Opacity, filters and blending ───────────────────────────────────────────

test('opacity fails outside @keyframes and disabled rules', () => {
  assert.equal(count('p { opacity: 0.5; }'), 1);
  assert.equal(count('p { opacity: 0.9; }'), 1);
  assert.match(check('p { opacity: 0.5; }')[0], /:disabled/);
});

test('opacity passes in @keyframes, also inside @media', () => {
  const text = lines(
    '@keyframes fade-in {',
    '  from { opacity: 0; }',
    '  to { opacity: 1; }',
    '}',
    '@media (prefers-reduced-motion: no-preference) {',
    '  @keyframes fade-up { from { opacity: 0; } }',
    '}',
  );
  assert.equal(count(text), 0);
});

test('opacity passes in :disabled and [aria-disabled="true"] rules', () => {
  const text = lines(
    'button:disabled { opacity: 0.5; }',
    'a[aria-disabled="true"] { opacity: 0.5; }',
    "a[aria-disabled='true'] { opacity: 0.5; }", // single quotes mean the same in CSS
    '.btn:is(:disabled, [aria-disabled="true"]) { opacity: 0.5; }',
    ':where(:disabled) { opacity: 0.5; }',
    '.field:has(:disabled) .label { opacity: 0.6; }',
  );
  assert.equal(count(text), 0);
});

test('a disabled rule around this one counts, with @media in between', () => {
  const text = lines(
    '.btn { &:disabled { opacity: 0.5; } }',
    '.btn:disabled { &:hover { opacity: 0.5; } }',
    '.btn:disabled { @media (hover: hover) { opacity: 0.5; } }',
  );
  assert.equal(count(text), 0);
});

test('a rule that is not disabled in every selector fails', () => {
  assert.equal(count('.a:disabled, .b { opacity: 0.5; }'), 1);
  assert.equal(count('.btn:not(:disabled):hover { opacity: 0.8; }'), 1);
  assert.equal(count('.btn { &:hover { opacity: 0.8; } }'), 1);
});

test('[disabled] does not count, and the message says to write :disabled', () => {
  const problems = check('button[disabled] { opacity: 0.5; }');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /:disabled/);
});

test('filter and blending pass only in disabled rules, not in @keyframes', () => {
  for (const declaration of [
    'filter: grayscale(1)',
    '-webkit-filter: grayscale(1)',
    'mix-blend-mode: multiply',
    'backdrop-filter: blur(4px)',
    '-webkit-backdrop-filter: blur(4px)',
    'background-blend-mode: multiply',
    'fill-opacity: 0.4',
    'stroke-opacity: 0.4',
    'stop-opacity: 0.4',
    'flood-opacity: 0.4',
  ]) {
    assert.equal(count(`p { ${declaration}; }`), 1, declaration);
    assert.equal(count(`@keyframes k { from { ${declaration}; } }`), 1, declaration);
    assert.equal(count(`button:disabled { ${declaration}; }`), 0, declaration);
  }
});

test('the values that change nothing pass anywhere: opacity: 1, filter: none, mix-blend-mode: normal', () => {
  for (const declaration of [
    'opacity: 1',
    'opacity: 1 !important',
    'OPACITY: 1',
    'opacity: 1 ! important',
    'opacity: /* reset */ 1',
    'filter: none',
    '-webkit-filter: none',
    'backdrop-filter: none',
    '-webkit-backdrop-filter: none',
    'mix-blend-mode: normal',
    'background-blend-mode: normal',
    'fill-opacity: 1',
    'stroke-opacity: 1',
    'stop-opacity: 1',
    'flood-opacity: 1',
  ]) {
    assert.equal(count(`p { ${declaration}; }`), 0, declaration);
    assert.equal(count(`input::placeholder { ${declaration}; }`), 0, declaration);
    assert.equal(count(`@keyframes k { to { ${declaration}; } }`), 0, declaration);
  }
});

test('values next to the neutral ones still fail outside the allowed places', () => {
  for (const declaration of [
    'opacity: 0.99',
    'opacity: 1.0',
    'opacity: var(--x)',
    'filter: none blur(2px)',
    'filter: blur(0)',
    'mix-blend-mode: multiply',
    'fill-opacity: 0',
  ]) {
    assert.equal(count(`p { ${declaration}; }`), 1, declaration);
  }
});

test('a neutral value passes in CSS text wherever it sits', () => {
  assert.equal(count('<template><p style="opacity: 1">x</p></template>', 'a.vue'), 0);
  assert.equal(count('<template><p :style="\'opacity: 1\'">x</p></template>', 'a.vue'), 0);
  assert.equal(count("el.style.cssText = 'opacity: 1';", 'a.ts'), 0);
  assert.equal(count('<template><p style="opacity: 0.5">x</p></template>', 'a.vue'), 1);
});

test('a neutral value set as a JavaScript value or an attribute still fails', () => {
  assert.equal(count('<template><p :style="{ opacity: 1 }">x</p></template>', 'a.vue'), 1);
  assert.equal(count('<template><svg><rect opacity="1" /></svg></template>', 'a.vue'), 1);
  assert.equal(count("el.style.opacity = '1';", 'a.ts'), 1);
  assert.equal(count("el.style.setProperty('opacity', '1');", 'a.ts'), 1);
});

test('outside a disabled rule, a filter is one problem, whatever it holds', () => {
  const problems = check('p { filter: drop-shadow(0 0 2px red); }');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /:disabled/);
});

test('in a disabled rule, filter functions pass but drop-shadow() still fails', () => {
  const text =
    'button:disabled { filter: grayscale(1) brightness(0.9) contrast(0.8) saturate(0) opacity(0.6) blur(1px); }';
  assert.equal(count(text), 0);
  const problems = check('button:disabled { filter: drop-shadow(0 0 2px red); }');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /drop-shadow\(\)/);
});

test('opacity, filters and blending set from code always fail', () => {
  const sfc = lines(
    '<script setup lang="ts">',
    "el.style.opacity = '0';",
    "el.style.setProperty('filter', 'grayscale(1)');",
    "const vnode = h('p', { style: { opacity: 0 } });",
    '</script>',
    '<template>',
    '  <p :style="{ opacity: 0.5 }">a</p>',
    '  <p style="mix-blend-mode: multiply">b</p>',
    '  <p v-bind="{ style: { opacity: 0.5 } }">c</p>',
    '  <svg opacity="0.5"><path fill-opacity="0.4" stroke-opacity="0.4" /><g filter="url(#f)" /></svg>',
    '  <svg><stop stop-opacity="0.5" /><feFlood flood-opacity="0.5" /></svg>',
    '</template>',
  );
  const problems = check(sfc, 'x.vue');
  // line 10 has four attributes, line 11 two; every other line one problem
  assert.deepEqual(
    problems.map((p) => Number(/^x\.vue:(\d+):/.exec(p)[1])),
    [2, 3, 4, 7, 8, 9, 10, 10, 10, 10, 11, 11],
  );
  for (const problem of problems) assert.match(problem, /:disabled/);
});

test('CSS written in a string keeps its selectors', () => {
  assert.equal(count("const css = '.x:disabled { opacity: 0.5 }';", 'x.ts'), 0);
  assert.equal(count("const css = 'opacity: 0.5';", 'x.ts'), 1);
});

test('code that only names opacity or filter outside a style passes', () => {
  const sfc = lines(
    '<script setup lang="ts">',
    "const route = { query: { filter: 'pending' } };",
    "const state = { filter: '', opacity: 1 };",
    'defineProps<{ opacity?: number }>();',
    'const shown = items.filter((item) => item.visible);',
    '</script>',
  );
  assert.deepEqual(check(sfc, 'x.vue'), []);
});

// ── Edge cases ──────────────────────────────────────────────────────────────

test('function names are matched in any case: VAR( is var(', () => {
  assert.equal(count('.btn { background: VAR(--btn-bg); }'), 1);
  assert.equal(count('p { color: Var(--theme-accent); }'), 1);
  assert.equal(count(`<p :style="{ color: 'VAR(--theme-accent)' }">a</p>`, 'x.vue'), 1);
});

test('tokens are looked up in opacity and filter properties too, and var() is allowed there', () => {
  assert.equal(count('.x:disabled { opacity: var(--theme-accent); }'), 1);
  assert.equal(count('.x:disabled { opacity: var(--theme-spcae-4); }'), 1);
  assert.equal(count('.x:disabled { filter: blur(var(--theme-space-4)); }'), 0);
});

test('a list inside :is() or :where() must say disabled in every part', () => {
  assert.equal(count(':is(:disabled, .b) { opacity: 0.5; }'), 1);
  assert.equal(count('.x:where(:disabled, :hover) { opacity: 0.5; }'), 1);
  assert.equal(count(':is(.a, .b):disabled { opacity: 0.5; }'), 0);
  assert.equal(count('.x:is(:disabled, [aria-disabled="true"]) { opacity: 0.5; }'), 0);
});

test('declaring --theme- or --chapelcore- from code fails whatever the value is', () => {
  const sfc = lines(
    '<template>',
    `  <p :style="{ '--theme-radius-md': 4 }">a</p>`,
    `  <p :style="{ '--theme-link': props.color }">b</p>`,
    '</template>',
  );
  const problems = check(sfc, 'x.vue');
  assert.equal(problems.length, 2);
  assert.match(problems[0], /^x\.vue:2: .*--theme-radius-md.*declared here/);
  assert.match(problems[1], /^x\.vue:3: .*--theme-link.*declared here/);
});

test('braces inside strings do not end a style object', () => {
  assert.equal(count("h('p', { style: { content: '}', opacity: 0 } });", 'x.ts'), 1);
  assert.equal(count("h('p', { style: { content: '{', color: 'red' } }); const a = 1;", 'x.ts'), 1);
});

test('many unclosed style objects are still quick', () => {
  const start = Date.now();
  check('style: { '.repeat(20000), 'x.ts');
  assert.ok(Date.now() - start < 1000, `took ${Date.now() - start} ms`);
});

test('currentColor inside a url() or a string is not a background color', () => {
  assert.equal(count('p { background: url(icons/currentcolor.svg) no-repeat; }'), 0);
  assert.equal(count('p { background: url("a-currentcolor.svg"); }'), 0);
  assert.equal(count('p { background: url(x.svg) currentColor; }'), 1);
});

test('a component can have a prop called opacity or filter; an element cannot', () => {
  const sfc = lines(
    '<template>',
    '  <MyIcon :opacity="0.5" filter="x" />',
    '  <my-icon opacity="0.5" />',
    '  <svg opacity="0.5" />',
    '  <feFlood flood-opacity="0.5" />',
    '</template>',
  );
  const problems = check(sfc, 'x.vue');
  assert.equal(problems.length, 2);
  assert.match(problems[0], /^x\.vue:4:/);
  assert.match(problems[1], /^x\.vue:5:/);
});

test('property names in messages are lowercase', () => {
  const [problem] = check('p { Background-Color: var(--theme-text); }');
  assert.match(problem, /background-color takes background tokens/);
  const [attribute] = check('<p style="Mix-Blend-Mode: multiply">a</p>', 'x.vue');
  assert.match(attribute, /"mix-blend-mode"/);
});

test('tokenKinds: any two themes that disagree stop the check, not only the first pair', () => {
  const surface = ['surface', 'background'];
  const one = theme('one', [surface], CSS.replace('--theme-text: #000;', ''));
  const two = theme('two', [['text', 'text'], surface], CSS);
  const three = theme('three', [['text', 'ui'], surface], CSS);
  assert.throws(() => tokenKinds([one, two, three]), /--theme-text.*two.*three/s);
});

test('shorthand keys in a style are styles too: { opacity } and { color }', () => {
  assert.equal(count('<p :style="{ opacity }">a</p>', 'x.vue'), 1);
  assert.equal(count('<p :style="{ color }">a</p>', 'x.vue'), 1);
  assert.equal(count("h('p', { style: { opacity, color } });", 'x.ts'), 2);
  assert.equal(count('const { opacity, color } = props;', 'x.ts'), 0);
});

test('camelCase vendor-prefixed names are read as -webkit- properties', () => {
  assert.equal(count("el.style.webkitFilter = 'blur(1px)';", 'x.ts'), 1);
  assert.equal(count(`<p :style="{ webkitBackdropFilter: 'blur(1px)' }">a</p>`, 'x.vue'), 1);
  assert.equal(count("el.style.webkitTextFillColor = 'var(--theme-text)';", 'x.ts'), 0);
});

test('a :has() list must say disabled in every part, like :is() and :where()', () => {
  assert.equal(count('.card:has(:disabled, .x) { opacity: 0.5; }'), 1);
  assert.equal(count('.field:has(:disabled) .label { opacity: 0.5; }'), 0);
});

test('bindings with modifiers and the case-insensitive attribute flag are read', () => {
  assert.equal(count('<p :style.prop="{ opacity: 0 }">a</p>', 'x.vue'), 1);
  assert.equal(count('a[aria-disabled="true" i] { opacity: 0.5; }'), 0);
});

test('at-rules are never disabled rules; vendor-prefixed @keyframes count', () => {
  assert.equal(count('@media (a:disabled) { p { opacity: 0.5; } }'), 1);
  assert.equal(count('@-webkit-keyframes k { from { opacity: 0; } }'), 0);
});

test('a custom property ending in color holds anything', () => {
  assert.equal(accepts('--link-color'), null);
  assert.equal(tokenProblem('--link-color', '--brand', TOKENS), null);
  assert.equal(tokenProblem('--x-color', '--theme-space-4', TOKENS), null);
});

test('loadThemes: reads the folders that have tokens.json and tokens.css, sorted by name', () => {
  const root = mkdtempSync(join(tmpdir(), 'themes-'));
  try {
    const make = (folder, files) => {
      mkdirSync(join(root, 'libs/shared/theme', folder), { recursive: true });
      for (const [file, text] of Object.entries(files)) {
        writeFileSync(join(root, 'libs/shared/theme', folder, file), text);
      }
    };
    make('zebra', { 'tokens.json': '{"prefix":"theme"}', 'tokens.css': ':root {}' });
    make('apple', { 'tokens.json': '{"prefix":"theme"}', 'tokens.css': ':root {}' });
    make('half', { 'tokens.json': '{"prefix":"theme"}' });
    make('css', { 'base.css': 'p {}' });
    assert.deepEqual(
      loadThemes(root).map((t) => t.name),
      ['apple', 'zebra'],
    );
    assert.deepEqual(loadThemes(join(root, 'nothing')), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('tokenKinds: a --theme-shadow- name without a shadow token is a non-color token', () => {
  const kindsOf = tokenKinds([
    theme('one', [['text', 'text']], `${CSS} :root { --theme-shadow-fake: none; }`),
  ]);
  assert.equal(kindsOf.get('--theme-shadow-soft'), 'shadow');
  assert.equal(kindsOf.get('--theme-shadow-fake'), 'non-color');
});

// ── Files ───────────────────────────────────────────────────────────────────

test('isChecked: the apps, the component library and the theme outside its generated files', () => {
  for (const path of [
    'apps/web/nuxt/app/app.vue',
    'apps/admin/nuxt/app/assets/main.css',
    'apps/web/nuxt/public/favicon.svg',
    'apps/web/nuxt/nuxt.config.ts',
    'apps/admin/nuxt/app/plugins/x.js',
    'apps/web/nuxt/app/x.mjs',
    'apps/web/nuxt/app/x.html',
    'libs/ts/vue/ui/src/CcButton.vue',
    'libs/shared/theme/css/base.css',
    'libs/shared/theme/libby/extra.css',
    'libs/shared/theme/css/tokens.css',
    'libs/shared/theme/css/logo/x.svg',
    'libs/shared/theme/libby/sub/tokens.css',
  ]) {
    assert.equal(isChecked(path), true, path);
  }
});

test('isChecked: not the generated files, logos, brand kits, scripts or other files', () => {
  for (const path of [
    'libs/shared/theme/libby/tokens.css',
    'libs/shared/theme/libby/swatches.css',
    'libs/shared/theme/libby/tokens.json',
    'libs/shared/theme/libby/logo/seal.svg',
    'libs/shared/brand/graphite/logo.svg',
    'libs/shared/brand/graphite/tokens.css',
    'libs/ts/native/core/src/index.ts',
    'apps/api/laravel/resources/css/app.css',
    'scripts/check-colors.mjs',
    'apps/web/nuxt/README.md',
    'apps/web/nuxt/package.json',
  ]) {
    assert.equal(isChecked(path), false, path);
  }
});

// ── Raw colors (carried over from the system-color check) ───────────────────

test('css: the keywords that are not colors of their own pass', () => {
  const text = lines(
    ':root { color-scheme: light dark; }',
    'input { outline: 2px solid currentColor; }',
    'p { border-color: transparent; color: inherit !important; text-decoration: underline; }',
    'p { box-shadow: 0 0 0 2px currentColor; }',
    'p { background: url("red.png") no-repeat transparent; border-top: 1px solid CURRENTCOLOR; }',
  );
  assert.deepEqual(check(text, 'apps/admin/nuxt/app/assets/main.css'), []);
});

test('css: no system color passes, in any case, also for forced colors', () => {
  for (const value of [
    'Canvas',
    'CanvasText',
    'canvastext',
    'LinkText',
    'VisitedText',
    'ButtonFace',
    'ButtonText',
    'ButtonBorder',
    'Field',
    'FieldText',
    'GrayText',
    'Mark',
    'Highlight',
    'HighlightText',
    'ActiveText',
    'AccentColor',
    'SelectedItem',
    'Window',
    'WindowText',
    'ThreeDFace',
    'Background',
    '-webkit-link',
  ]) {
    assert.equal(count(`p { color: ${value}; }`), 1, value);
    assert.equal(count(`@media (forced-colors: active) { p { color: ${value}; } }`), 1, value);
  }
});

test('css: comments, selectors, media queries and properties without color pass', () => {
  const text = lines(
    '/* was color: #c00; background: red; */',
    '@media (prefers-color-scheme: dark) { p { color: var(--theme-text); } }',
    'p { font: 1rem system-ui; transition: color 0.2s, background 0.2s; }',
    'a:visited, button:active { color: var(--theme-link); }',
  );
  assert.equal(count(text), 0);
});

test('css: hex colors fail in any case, naming the file, the line and the color', () => {
  const text = lines('p {', '  color: #fff;', '  background: #AbCdEf;', '}');
  const problems = check(text, 'apps/web/nuxt/app/x.css');
  assert.equal(problems.length, 2);
  assert.match(problems[0], /^apps\/web\/nuxt\/app\/x\.css:2: .*"#fff"/);
  assert.match(problems[1], /^apps\/web\/nuxt\/app\/x\.css:3: .*"#AbCdEf"/);
});

test('css: color functions and gradients fail, even around allowed keywords', () => {
  for (const value of [
    'rgb(0 0 0)',
    'RGBA(0, 0, 0, 0.5)',
    'hsl(120 50% 50%)',
    'hwb(0 0% 0%)',
    'lab(50% 0 0)',
    'lch(50% 0 0)',
    'oklab(0.5 0 0)',
    'oklch(0.5 0.1 120)',
    'color(srgb 1 0 0)',
    'color-mix(in srgb, inherit, transparent)',
    'light-dark(inherit, transparent)',
    'linear-gradient(inherit, transparent)',
  ]) {
    assert.equal(count(`p { background: ${value}; }`), 1, value);
  }
});

test('css: named colors fail, in any case and with !important', () => {
  for (const value of ['red', 'Red', 'rebeccapurple', 'gray', 'white', 'black', 'red !important']) {
    assert.equal(count(`p { color: ${value}; }`), 1, value);
  }
});

test('css: any word that is not an allowed color or a known keyword fails (allow-list)', () => {
  assert.equal(count('p { color: brandblue; }'), 1);
});

test('css: the arithmetic in calc() is not a color, and a color beside it still fails', () => {
  assert.equal(count('p { border-radius: calc(var(--theme-radius-md) - 1px) 0; }'), 0);
  assert.equal(count('p { border-width: calc(1px + 2px * 3); }'), 0);
  assert.equal(count('p { border-color: calc(1px - 1px) red; }'), 1);
  assert.equal(count('p { border-color: - red; }'), 1);
});

test('css: a color after a comma, in a later shadow or in a var() fallback fails', () => {
  assert.equal(count('p { box-shadow: 0 0 1px currentColor, 0 0 2px red; }'), 1);
  assert.equal(count('p { color: var(--theme-text, red); }'), 1);
  assert.equal(count('p { background: url("a.svg") #fff; }'), 1);
});

test('css: a declaration over several lines is checked, reporting the line of the color', () => {
  const text = lines('p {', '  box-shadow:', '    0 0 1px currentColor,', '    0 0 2px red;', '}');
  const problems = check(text, 'a.css');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^a\.css:4: .*"red"/);
});

test('css: minified CSS is checked', () => {
  assert.equal(count('p{color:red}a{background:#000}'), 2);
});

test('css: colors in shorthands, longhands, shadows and custom properties fail', () => {
  const text = lines(
    'p { border: 1px solid gray; border-inline-start: 1px solid gray; }',
    ':root { --accent: #0a0; --text: red; }',
    'p { text-shadow: 0 0 2px black; filter: drop-shadow(0 0 2px currentColor); }',
    'p { -webkit-text-stroke: 1px red; text-emphasis: dot green; outline-color: blue; }',
  );
  // gray twice (two properties), #0a0, red, black, filter outside a disabled rule, red, green, blue
  assert.equal(count(text), 9);
});

// ── Vue single-file components ──────────────────────────────────────────────

test('vue: a color in a <style> block fails with its line number in the file', () => {
  const sfc = lines(
    '<template>',
    '  <p>Color: red. Background: #105</p>',
    '</template>',
    '',
    '<style scoped>',
    'p {',
    '  color: red;',
    '}',
    '</style>',
  );
  const problems = check(sfc, 'apps/admin/nuxt/app/app.vue');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^apps\/admin\/nuxt\/app\/app\.vue:7: .*"red"/);
});

test('vue: page text, class names and plain strings in the script pass', () => {
  const sfc = lines(
    '<script setup lang="ts">',
    "const tone = 'red';",
    "const label = 'Gold star: all systems OK (see issue #105)';",
    '</script>',
    '<template>',
    '  <p class="red">Color: red. Background: #105</p>',
    '</template>',
  );
  assert.equal(count(sfc, 'x.vue'), 0);
});

test('vue: style attributes, :style and v-bind:style bindings are checked', () => {
  const sfc = lines(
    '<template>',
    '  <p style="color: navy">a</p>',
    `  <p :style="{ backgroundColor: '#000' }">b</p>`,
    `  <p v-bind:style="{ 'border-color': 'red' }">c</p>`,
    `  <p :style="{ color: 'inherit' }">d</p>`,
    '</template>',
  );
  const problems = check(sfc, 'x.vue');
  assert.equal(problems.length, 3);
  assert.match(problems[0], /^x\.vue:2: .*"navy"/);
  assert.match(problems[1], /^x\.vue:3: .*"#000"/);
  assert.match(problems[2], /^x\.vue:4: .*"red"/);
});

test('vue: a color computed in code fails, because it cannot be checked', () => {
  const sfc = lines(
    '<script setup lang="ts">',
    "const style = { color: tone, borderColor: dark ? 'white' : 'black' };",
    '</script>',
    '<template>',
    '  <p :style="{ color: tone }">a</p>',
    '</template>',
    '<style>',
    'p { color: v-bind(tone); }',
    '</style>',
  );
  assert.equal(count(sfc, 'x.vue'), 4);
});

test('vue: color attributes in the template are checked', () => {
  const sfc = lines(
    '<template>',
    '  <svg><path fill="red" stroke="#000" /><path fill="none" stroke="currentColor" /></svg>',
    '  <svg><path :fill="tone" /></svg>',
    '</template>',
  );
  assert.equal(count(sfc, 'x.vue'), 3);
});

test('vue: a <style> in another language fails, since it cannot be checked', () => {
  const sfc = lines('<style lang="scss">', '$accent: Canvas;', '</style>');
  const problems = check(sfc, 'x.vue');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^x\.vue:1: .*plain CSS/);
});

// ── TypeScript ──────────────────────────────────────────────────────────────

test('ts: CSS inside a string and color properties of objects are checked; messages pass', () => {
  const ts = lines(
    'export default defineNuxtConfig({',
    "  app: { head: { style: [{ innerHTML: 'body { background: #fafafa }' }] } },",
    '});',
    "const message = 'Gold star: all systems OK (see issue #105)';",
    "const style = { 'background-color': 'red', color: 'currentColor' };",
  );
  const problems = check(ts, 'apps/web/nuxt/nuxt.config.ts');
  assert.equal(problems.length, 2);
  assert.match(problems[0], /^apps\/web\/nuxt\/nuxt\.config\.ts:2: .*"#fafafa"/);
  assert.match(problems[1], /^apps\/web\/nuxt\/nuxt\.config\.ts:5: .*"red"/);
});

test('a problem says how to fix it', () => {
  const [raw] = check('p { color: red; }', 'a.css');
  assert.match(raw, /theme token/);
  assert.match(raw, /currentColor/);
  assert.doesNotMatch(raw, /system color|Canvas/);
  const [computed] = check('const style = { color: tone };', 'x.ts');
  assert.doesNotMatch(computed, /system color/);
  const [role] = check('p { color: var(--theme-accent); }', 'a.css');
  assert.match(role, /--theme-accent/);
  assert.match(role, /decorative/);
  assert.match(role, /text/);
});

test('attributes in single quotes or without quotes are checked', () => {
  const sfc = lines(
    '<template>',
    "  <p style='color: red'>a</p>",
    "  <svg><rect fill='#f00' /><rect stroke=blue /></svg>",
    '</template>',
  );
  assert.equal(count(sfc, 'x.vue'), 3);
});

test('an SVG file is checked like a template', () => {
  const svg = "<svg xmlns='http://www.w3.org/2000/svg'><path fill='#f00' d='M0 0h1v1z'/></svg>";
  assert.equal(count(svg, 'apps/web/nuxt/public/logo.svg'), 1);
});

test('a property name in capitals is still a property', () => {
  assert.equal(count('p { COLOR: red; BACKGROUND: blue; }'), 2);
});

test('a template literal that computes part of a declaration fails', () => {
  assert.equal(count('const s = `color: ${tone}`;', 'x.ts'), 1);
  const sfc = lines('<template>', '  <p :style="`color: ${tone}`">a</p>', '</template>');
  assert.equal(count(sfc, 'x.vue'), 1);
});

test('style set from code fails: .style.x =, setProperty() and a v-bind object', () => {
  const ts = lines(
    "el.style.color = 'red';",
    "el.style.setProperty('background', '#000');",
    'el.style.backgroundColor = tone;',
  );
  assert.equal(count(ts, 'x.ts'), 3);
  const sfc = lines('<template>', `  <p v-bind="{ style: 'color: red' }">a</p>`, '</template>');
  assert.equal(count(sfc, 'x.vue'), 1);
});

test('code that only looks like a color property passes', () => {
  const ts = lines(
    'interface Look { color: string; background: string | null }',
    'function pick(items: Item[], filter: Filter): void {}',
    'const flags = { masked: true, outlined: false, borderless: true, outlineOffset: 2 };',
    "const secret = { maskedValue: '••••' };",
    "const style = { color: 'inherit' as const };",
  );
  assert.deepEqual(check(ts, 'x.ts'), []);
  assert.equal(
    count('<template><!-- style="color: red" was removed --><p /></template>', 'x.vue'),
    0,
  );
});

test('a long line with an unclosed string full of backslashes is still quick', () => {
  const start = Date.now();
  check(
    `const pattern = '${'\\\\'.repeat(40)}x; const style = { color: '${'\\\\'.repeat(40)}x`,
    'x.ts',
  );
  assert.ok(Date.now() - start < 1000, `took ${Date.now() - start} ms`);
});
