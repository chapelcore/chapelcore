// check-contrast.test.mjs — unit tests for scripts/lib/contrast.mjs and scripts/check-contrast.mjs.
// Why: the contrast gate is what keeps every theme readable in light and dark mode (CLAUDE.md
// step 8). A gate that computes a ratio wrong, or misses a rule, would let an unreadable pair
// through, so it is tested itself: the math against known values, each rule with a theme that
// breaks only that rule, and the real themes and brand kits.
// How it connects: run with Node's built-in test runner (`pnpm test:scripts`) in the CI
// `test-js` job; `pnpm check:contrast` runs the gate over the real files.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  brandProblems,
  contrastRatio,
  formatRatio,
  relativeLuminance,
  resolve,
  themePairs,
  themeProblems,
} from './lib/contrast.mjs';
import { checkContrast } from './check-contrast.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const round = (ratio, digits = 2) => Number(ratio.toFixed(digits));

/** A small theme that passes: dark gray text and a mid-gray ui color on white and near-white. */
function theme() {
  return {
    palette: { gray: { 100: '#f4f4f4', 500: '#767676', 900: '#222222' }, white: '#ffffff' },
    color: {
      page: { light: 'white', dark: 'gray-900', role: 'background', use: 'Page' },
      card: { light: 'gray-100', dark: 'gray-900', role: 'background', use: 'Card' },
      ink: { light: 'gray-900', dark: 'white', role: 'text', on: ['page', 'card'], use: 'Text' },
      ring: { light: 'gray-500', dark: 'gray-100', role: 'ui', on: ['page'], use: 'Focus' },
      rule: { light: 'gray-100', dark: 'gray-500', role: 'decorative', use: 'Lines' },
    },
  };
}

/** The theme with one change made by `edit`. */
function themeWith(edit) {
  const tokens = theme();
  edit(tokens);
  return tokens;
}

// ── The math ────────────────────────────────────────────────────────────────

test('relative luminance: black is 0 and white is 1', () => {
  assert.equal(relativeLuminance('#000000'), 0);
  assert.equal(relativeLuminance('#ffffff'), 1);
});

test('relative luminance: very dark channels use the straight-line part of the formula', () => {
  // 0x0a is 10/255 = 0.039, below the 0.04045 cutoff, so each channel is 0.039 / 12.92.
  assert.equal(round(relativeLuminance('#0a0a0a'), 6), 0.003035);
  assert.equal(round(contrastRatio('#0a0a0a', '#000000')), 1.06);
  assert.equal(round(contrastRatio('#0a0a0a', '#ffffff')), 19.8);
});

test('contrast: black on white is 21:1, in either order', () => {
  assert.equal(contrastRatio('#000000', '#ffffff'), 21);
  assert.equal(contrastRatio('#ffffff', '#000000'), 21);
});

test('contrast: a color on itself is 1:1', () => {
  assert.equal(contrastRatio('#2d6a4f', '#2d6a4f'), 1);
});

test('contrast: #767676 on white is 4.54:1, the lightest gray that passes 4.5', () => {
  assert.equal(round(contrastRatio('#767676', '#ffffff')), 4.54);
  assert.ok(contrastRatio('#777777', '#ffffff') < 4.5);
});

test('contrast: hex digits may be upper or lower case', () => {
  assert.equal(contrastRatio('#ABCDEF', '#123456'), contrastRatio('#abcdef', '#123456'));
});

test('contrast: the archived build failing pairs (phase-2.md §3.2)', () => {
  const cases = [
    ['#9ca3af', '#ffffff', 2.54], // placeholder gray on white
    ['#e0dbd2', '#ffffff', 1.38], // input border: the archive's stone-200 on white
    ['#3a7d8c', '#faf8f5', 4.41], // kootenai-500 on the archive's page (stone-50)
    ['#3a7d8c', '#f4f1ec', 4.15], // kootenai-500 on the original stone-100
    ['#c9962b', '#faf8f5', 2.51], // gold-500 on the archive's page
    ['#c9962b', '#ffffff', 2.66], // gold-500 on white
    ['#4a9068', '#ffffff', 3.83], // the archive's forest-400 focus ring on white
  ];
  for (const [foreground, background, expected] of cases) {
    assert.equal(round(contrastRatio(foreground, background)), expected, foreground);
  }
});

test('format: rounded to two decimals; a failure never shows the minimum it missed', () => {
  assert.equal(formatRatio(4.916), '4.92');
  assert.equal(formatRatio(4.1497, 4.5), '4.15');
  assert.equal(formatRatio(4.4972, 4.5), '4.49');
  assert.equal(formatRatio(2.9993, 3), '2.99');
  assert.equal(formatRatio(4.4972), '4.50');
});

// ── Palette references ──────────────────────────────────────────────────────

test('resolve: a family and step, or a single-color family', () => {
  const { palette } = theme();
  assert.equal(resolve(palette, 'gray-500'), '#767676');
  assert.equal(resolve(palette, 'white'), '#ffffff');
});

test('resolve: unknown names, hex codes and see-through colors resolve to nothing', () => {
  const palette = { gray: { 500: '#767676', 600: '#76767680', 700: '#777' }, white: '#ffffff' };
  for (const reference of [
    'gray-400',
    'grey-500',
    'gray',
    'black',
    '#767676',
    'gray-600',
    'gray-700',
    'white-500',
    'toString',
    'gray-constructor',
  ]) {
    assert.equal(resolve(palette, reference), undefined, reference);
  }
  assert.equal(resolve(palette, undefined), undefined);
});

// ── The pairs ───────────────────────────────────────────────────────────────

test('pairs: one per foreground, per background in its on list, per mode', () => {
  const pairs = themePairs(theme());
  assert.equal(pairs.length, 6); // ink on page and card, ring on page; light and dark each
  const ring = pairs.find((p) => p.foreground === 'ring' && p.mode === 'light');
  assert.deepEqual(
    { ...ring, ratio: round(ring.ratio) },
    { foreground: 'ring', background: 'page', mode: 'light', role: 'ui', minimum: 3, ratio: 4.54 },
  );
  assert.equal(pairs.find((p) => p.foreground === 'ink').minimum, 4.5);
});

test('pairs: background and decorative tokens make no pairs, even with an on list', () => {
  const tokens = themeWith((t) => {
    t.color.rule.on = ['page'];
    t.color.card.on = ['page'];
  });
  assert.deepEqual(themePairs(tokens), themePairs(theme()));
});

// ── The rules: what passes ──────────────────────────────────────────────────

test('rules: a sound theme has no problems', () => {
  assert.deepEqual(themeProblems(theme()), []);
});

test('rules: a ui token needs only 3:1, so a pair at 4.48:1 passes as ui', () => {
  const tokens = themeWith((t) => {
    t.palette.gray[500] = '#777777'; // 4.48:1 on white
  });
  assert.ok(themePairs(tokens).find((p) => p.foreground === 'ring').ratio < 4.5);
  assert.deepEqual(themeProblems(tokens), []);
});

// ── The rules: what fails (each theme breaks one rule) ──────────────────────

test('rules: a text pair below 4.5:1 fails, naming the pair, the mode and the ratio', () => {
  const tokens = themeWith((t) => {
    t.color.ink.light = 'gray-500';
    t.palette.gray[500] = '#777777';
  });
  assert.deepEqual(themeProblems(tokens), [
    'ink on page (light): 4.48:1, needs 4.5:1',
    'ink on card (light): 4.07:1, needs 4.5:1',
  ]);
});

test('rules: a text pair just under 4.5:1 fails; the ratio is compared before rounding', () => {
  const tokens = themeWith((t) => {
    t.color.ink.light = 'gray-500';
    t.palette.gray[500] = '#767776'; // 4.4962:1 on white, which rounds to 4.50
  });
  assert.deepEqual(themeProblems(tokens), [
    'ink on page (light): 4.49:1, needs 4.5:1',
    'ink on card (light): 4.09:1, needs 4.5:1',
  ]);
});

test('rules: a ui pair below 3:1 fails', () => {
  const tokens = themeWith((t) => {
    t.palette.gray[700] = '#555555'; // 2.13:1 on gray-900
    t.color.ring.dark = 'gray-700';
  });
  assert.deepEqual(themeProblems(tokens), ['ring on page (dark): 2.13:1, needs 3:1']);
});

test('rules: a ui pair just under 3:1 fails', () => {
  const tokens = themeWith((t) => {
    t.palette.gray[500] = '#879a87'; // 2.9990:1 on white, which rounds to 3.00
  });
  assert.deepEqual(themeProblems(tokens), ['ring on page (light): 2.99:1, needs 3:1']);
});

test('rules: a dark-mode failure is reported for dark mode only', () => {
  const tokens = themeWith((t) => {
    t.color.ink.dark = 'gray-900';
  });
  assert.deepEqual(themeProblems(tokens), [
    'ink on page (dark): 1.00:1, needs 4.5:1',
    'ink on card (dark): 1.00:1, needs 4.5:1',
  ]);
});

test('rules: a token with no role, or a role not in the list, fails', () => {
  for (const role of [undefined, 'link', 'Text', 'toString']) {
    const tokens = themeWith((t) => {
      t.color.rule.role = role;
    });
    assert.deepEqual(
      themeProblems(tokens),
      ['color.rule: role must be one of text, ui, background, decorative'],
      String(role),
    );
  }
});

test('rules: a text or ui token without an on list, or with an empty or malformed one, fails', () => {
  const cases = [
    ['ink', undefined, 'color.ink: a text token needs a non-empty "on" list'],
    ['ring', [], 'color.ring: a ui token needs a non-empty "on" list'],
    ['ring', 'page', 'color.ring: a ui token needs a non-empty "on" list'],
    ['ring', { page: true }, 'color.ring: a ui token needs a non-empty "on" list'],
  ];
  for (const [name, on, expected] of cases) {
    const tokens = themeWith((t) => {
      t.color[name].on = on;
    });
    assert.deepEqual(themeProblems(tokens), [expected], JSON.stringify(on));
  }
});

test('rules: an on entry that is not a background token fails', () => {
  for (const entry of ['nowhere', 'rule', 'ink']) {
    const tokens = themeWith((t) => {
      t.color.ring.on = ['page', entry];
    });
    assert.deepEqual(
      themeProblems(tokens),
      [`color.ring.on: "${entry}" is not a background token`],
      entry,
    );
  }
});

test('rules: a background listed twice in an on list fails, and its pairs are checked once', () => {
  const tokens = themeWith((t) => {
    t.color.ink.on = ['page', 'card', 'page', 'page'];
    t.color.ink.dark = 'gray-900'; // fails on both backgrounds in dark mode
  });
  assert.deepEqual(themeProblems(tokens), [
    'color.ink.on: "page" is listed twice',
    'ink on page (dark): 1.00:1, needs 4.5:1',
    'ink on card (dark): 1.00:1, needs 4.5:1',
  ]);
  assert.equal(themePairs(tokens).filter((p) => p.foreground === 'ink').length, 4);
});

test('rules: a background or decorative token with an on list fails', () => {
  const tokens = themeWith((t) => {
    t.color.rule.on = ['page'];
    t.color.card.on = ['page'];
  });
  assert.deepEqual(themeProblems(tokens), [
    'color.card: only text and ui tokens have an "on" list',
    'color.rule: only text and ui tokens have an "on" list',
  ]);
});

test('rules: a value that is not an opaque palette color fails, for any role and mode', () => {
  const cases = [
    ['#222222', 'is not a palette color (such as forest-500 or white)', 'a hex code'],
    ['gray-950', 'is not a palette color (such as forest-500 or white)', 'a missing step'],
    ['gray-half', 'is not a palette color (such as forest-500 or white)', 'a see-through color'],
    [undefined, 'missing', 'no value'],
  ];
  for (const [name, mode] of [
    ['ink', 'light'],
    ['page', 'dark'],
    ['rule', 'dark'],
  ]) {
    for (const [value, message, why] of cases) {
      const tokens = themeWith((t) => {
        t.palette.gray.half = '#22222280';
        t.color[name][mode] = value;
      });
      const shown = value === undefined ? '' : `${JSON.stringify(value)} `;
      assert.deepEqual(
        themeProblems(tokens),
        [`color.${name}.${mode}: ${shown}${message}`],
        `${name}.${mode}: ${why}`,
      );
    }
  }
});

test('rules: a token that is not an object fails, and the rest are still checked', () => {
  const tokens = themeWith((t) => {
    t.color.rule = null;
    t.color.card.dark = 'white'; // ink is white in dark mode: 1.00:1
  });
  assert.deepEqual(themeProblems(tokens), [
    'color.rule: must be an object',
    'ink on card (dark): 1.00:1, needs 4.5:1',
  ]);
});

test('rules: a palette family name with a hyphen fails', () => {
  const tokens = themeWith((t) => {
    t.palette['river-stone'] = { 500: '#767676' };
  });
  assert.deepEqual(themeProblems(tokens), ['palette.river-stone: a family name has no hyphen']);
});

test('rules: a file without a palette or color object fails', () => {
  const message = 'a theme needs a "palette" object and a "color" object';
  for (const tokens of [null, [], {}, { palette: {} }, { color: {} }, { palette: [], color: {} }]) {
    assert.deepEqual(themeProblems(tokens), [message], JSON.stringify(tokens));
    assert.deepEqual(themePairs(tokens), []);
  }
});

// ── Brand kits ──────────────────────────────────────────────────────────────

/** The pairs phase-2.md §6.2 step 2 fixes for the brand kits: [foreground, background, minimum]. */
const BRAND_SPEC = [
  ['text', 'surface', 4.5],
  ['text', 'surface-raised', 4.5],
  ['text-muted', 'surface', 4.5],
  ['text-muted', 'surface-raised', 4.5],
  ['link', 'surface', 4.5],
  ['link', 'surface-raised', 4.5],
  ['on-primary', 'brand-primary', 4.5],
  ['focus', 'surface', 3],
  ['focus', 'surface-raised', 3],
  ['border', 'surface', 3],
  ['border', 'surface-raised', 3],
];

/** A brand kit with every token the fixed pairs use: dark text on white, white text on black. */
function kit() {
  const color = {};
  for (const name of ['text', 'text-muted', 'link', 'focus', 'border', 'brand-primary']) {
    color[name] = { light: '#222222', dark: '#f4f4f4' };
  }
  for (const name of ['surface', 'surface-raised', 'on-primary']) {
    color[name] = { light: '#ffffff', dark: '#000000' };
  }
  return { color };
}

test('brand: a kit whose fixed pairs pass has no problems', () => {
  assert.deepEqual(brandProblems(kit()), []);
});

test('brand: exactly the pairs phase-2.md §6.2 lists are checked, in both modes', () => {
  const tokens = kit();
  for (const token of Object.values(tokens.color)) {
    token.light = '#777777';
    token.dark = '#777777';
  }
  const expected = BRAND_SPEC.flatMap(([foreground, background, minimum]) =>
    ['light', 'dark'].map(
      (mode) => `${foreground} on ${background} (${mode}): 1.00:1, needs ${minimum}:1`,
    ),
  );
  assert.deepEqual(brandProblems(tokens), expected);
});

test('brand: a fixed pair below its minimum fails', () => {
  const tokens = kit();
  tokens.color.link.light = '#777777';
  tokens.color.border.dark = '#222222';
  assert.deepEqual(brandProblems(tokens), [
    'link on surface (light): 4.48:1, needs 4.5:1',
    'link on surface-raised (light): 4.48:1, needs 4.5:1',
    'border on surface (dark): 1.32:1, needs 3:1',
    'border on surface-raised (dark): 1.32:1, needs 3:1',
  ]);
});

test('brand: a missing token, a see-through value or a value that is not text fails', () => {
  const tokens = kit();
  delete tokens.color.focus;
  tokens.color.text.dark = '#f4f4f480';
  tokens.color.link.light = ['#222222'];
  assert.deepEqual(brandProblems(tokens), [
    'color.text.dark: "#f4f4f480" is not an opaque #rrggbb color',
    'color.link.light: ["#222222"] is not an opaque #rrggbb color',
    'color.focus.light: missing',
    'color.focus.dark: missing',
  ]);
});

// ── The real files ──────────────────────────────────────────────────────────

test("Libby's theme passes, and approves exactly these pairs", () => {
  const tokens = readJson('libs/shared/theme/libby/tokens.json');
  assert.deepEqual(themeProblems(tokens), []);
  const pairs = themePairs(tokens);
  assert.equal(pairs.length, 76); // 38 pairs, light and dark each
  const keys = [...new Set(pairs.map((p) => `${p.foreground} on ${p.background}`))];
  assert.deepEqual(keys, [
    // phase-2.md §4.3
    'text on surface',
    'text on surface-raised',
    'text on scripture-bg',
    // the extra tokens' pairs (§4.3 "More tokens the components need")
    'text on topbar-bg',
    'text on ghost-hover-bg',
    'text on danger-bg',
    'text-muted on surface',
    'text-muted on surface-raised',
    'placeholder on surface-raised',
    'link on surface',
    'link on surface-raised',
    'link-hover on surface',
    'link-hover on surface-raised',
    'nav-current-text on surface-raised',
    'nav-current-text on ghost-hover-bg',
    'nav-current-marker on surface-raised',
    'nav-current-marker on ghost-hover-bg',
    'on-primary on primary',
    'on-primary on primary-hover',
    'secondary-text on surface',
    'secondary-text on surface-raised',
    'card-header-text on card-header-bg',
    'accent-text on surface',
    'accent-text on surface-raised',
    'accent-text on scripture-bg',
    'border-control on surface',
    'border-control on surface-raised',
    'border-control on topbar-bg',
    'focus on surface',
    'focus on surface-raised',
    'focus on topbar-bg',
    'danger on surface',
    'danger on surface-raised',
    'danger on danger-bg',
    'selection-text on selection-bg',
    'badge-forest-text on badge-forest-bg',
    'badge-teal-text on badge-teal-bg',
    'badge-gold-text on badge-gold-bg',
  ]);
  const ratio = (foreground, background, mode) =>
    round(
      pairs.find(
        (p) => p.foreground === foreground && p.background === background && p.mode === mode,
      ).ratio,
    );
  assert.equal(ratio('text-muted', 'surface', 'light'), 4.92); // the lowest text pair
  assert.equal(ratio('on-primary', 'primary', 'dark'), 7.53);
  assert.equal(ratio('nav-current-marker', 'surface-raised', 'light'), 3.77);
  assert.equal(ratio('border-control', 'surface-raised', 'dark'), 4.3);
});

for (const name of ['graphite', 'keystone', 'rose']) {
  test(`the ${name} brand kit passes`, () => {
    assert.deepEqual(brandProblems(readJson(`libs/shared/brand/${name}/tokens.json`)), []);
  });
}

// ── The command ─────────────────────────────────────────────────────────────

/** A scratch repository with the given files, removed after `run`. */
function withRoot(files, run) {
  const root = mkdtempSync(join(tmpdir(), 'check-contrast-'));
  try {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(join(root, path, '..'), { recursive: true });
      writeFileSync(
        join(root, path),
        typeof content === 'string' ? content : JSON.stringify(content),
      );
    }
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('command: the real repository passes, listing every theme and kit', () => {
  const { lines, problems } = checkContrast(ROOT);
  assert.deepEqual(problems, []);
  for (const file of [
    'libs/shared/theme/libby/tokens.json',
    'libs/shared/brand/graphite/tokens.json',
    'libs/shared/brand/keystone/tokens.json',
    'libs/shared/brand/rose/tokens.json',
  ]) {
    assert.ok(lines.includes(file), file);
  }
  assert.ok(
    lines.some((line) =>
      /^ {2}text-muted on surface +needs 4\.5 +light 4\.92 +dark 8\.05$/.test(line),
    ),
  );
});

test('command: a failing pair is reported with its file', () => {
  const broken = themeWith((t) => {
    t.color.ink.light = 'gray-100';
  });
  const files = {
    'libs/shared/theme/t/tokens.json': broken,
    'libs/shared/brand/k/tokens.json': kit(),
  };
  withRoot(files, (root) => {
    const { problems } = checkContrast(root);
    assert.deepEqual(problems, [
      'libs/shared/theme/t/tokens.json: ink on page (light): 1.10:1, needs 4.5:1',
      'libs/shared/theme/t/tokens.json: ink on card (light): 1.00:1, needs 4.5:1',
    ]);
  });
});

test('command: a file that is not JSON, or is JSON of the wrong shape, fails with its name', () => {
  const files = {
    'libs/shared/theme/t/tokens.json': 'null',
    'libs/shared/brand/k/tokens.json': '{ not json',
  };
  withRoot(files, (root) => {
    const { problems } = checkContrast(root);
    assert.equal(problems.length, 2);
    assert.equal(
      problems[0],
      'libs/shared/theme/t/tokens.json: a theme needs a "palette" object and a "color" object',
    );
    assert.match(problems[1], /^libs\/shared\/brand\/k\/tokens\.json: not valid JSON/);
  });
});

test('command: a repository without a theme or a brand kit fails', () => {
  withRoot({ 'libs/shared/theme/css/base.css': '' }, (root) => {
    assert.deepEqual(checkContrast(root).problems, [
      'libs/shared/theme: no theme found',
      'libs/shared/brand: no brand kit found',
    ]);
  });
});
