// check-colors.mjs — fails the build if a color doesn't come from the theme, or a theme token is
// used in the wrong kind of property.
// Why: CLAUDE.md step 8 requires the WCAG AA contrast check for UI changes. The contrast gate
// (check-contrast.mjs) approves pairs of theme tokens; this check makes sure the apps, the
// component library and the theme's hand-written CSS use only those tokens, each in a property
// that takes its role (docs/plans/
// phase-2.md §6.2): `color` takes text tokens, `background` background tokens, borders text, ui
// or decorative ones, and so on. Hex, rgb(), named colors, colors computed in code and the
// brand's own tokens (outside the version badge) and the design page's swatch classes (outside
// that page) fail; so do opacity, filters and blending outside the places where they can't hide
// a contrast problem. The values that change nothing (opacity: 1, filter: none, mix-blend-mode:
// normal and their kin) pass in any CSS text. The browser's system colors (Canvas, CanvasText, …)
// stay allowed until 2.5 restyles the apps (phase-1.md §6.5, rule E6).
// It is an allow-list that errs on the side of failing: text that merely looks like a color
// declaration (a custom property holding a label, "Background: #105" inside a script string)
// fails too. It does not see colors behind computed keys (`{ [key]: 'red' }`), CSS escapes,
// images, the browser frame's `theme-color`, a declaration built by joining strings
// (`'color: ' + tone`), or files it doesn't read (.scss, .tsx, .cjs).
// How it connects: run as `pnpm check:colors` and in the CI `contrast` job. It reads the roles
// from libs/shared/theme/<theme>/tokens.json and the names from the generated tokens.css, and
// checks the git-tracked files that isChecked() selects. Tested by check-colors.test.mjs.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PREFIX } from './build-theme.mjs';

// ── Where the brand's tokens and the swatch sheet may be used ───────────────

const BADGE_FILE = 'apps/admin/nuxt/app/components/VersionBadge.vue';
const DESIGN_FILE = 'apps/web/nuxt/app/pages/design.vue';

// ── Raw colors: what may be written as a value ──────────────────────────────

const ALLOWED_COLORS = [
  'Canvas',
  'CanvasText',
  'LinkText',
  'VisitedText',
  'ButtonFace',
  'ButtonText',
  'ButtonBorder',
  'Field',
  'FieldText',
];
// Words that may appear in a color-taking property without being a color.
const KEYWORDS = `currentcolor transparent inherit initial unset revert none auto
solid dashed dotted double groove ridge inset outset hidden thin medium thick
underline overline line-through wavy dot circle sesame filled open
no-repeat repeat repeat-x repeat-y space round cover contain center top bottom left right
fixed scroll local border-box padding-box content-box text to`.split(/\s+/);
const ALLOWED_WORDS = new Set([...ALLOWED_COLORS.map((c) => c.toLowerCase()), ...KEYWORDS]);
// Functions whose arguments are checked like the rest of the value. Any other function
// (rgb(), gradients, color-mix(), drop-shadow(), v-bind(), …) fails; url() is skipped.
const ALLOWED_FUNCTIONS = new Set(['var', 'calc', 'min', 'max', 'clamp']);
// Properties that take a color: custom and preprocessor properties, every *color, these
// names, and these names followed by "-…" (border-inline-start, mask-image, …).
const COLOR_NAMES = new Set(['fill', 'stroke', 'box-shadow', 'text-shadow']);
const COLOR_FAMILIES = [
  'background',
  'border',
  'outline',
  'text-decoration',
  'text-emphasis',
  'column-rule',
  'mask',
];
// SVG and old HTML attributes that take a color, and the CSS property each one is read as.
const COLOR_ATTRIBUTES = new Map([
  ['fill', 'fill'],
  ['stroke', 'stroke'],
  ['color', 'color'],
  ['bgcolor', 'background'],
  ['stop-color', 'stop-color'],
  ['flood-color', 'flood-color'],
  ['lighting-color', 'lighting-color'],
]);
// Put in place of `${…}` in a template literal: it is computed, so it fails as a color.
const COMPUTED = 'computed-in-code';

const HINT =
  'use a theme token (var(--theme-…)), one of the allowed system colors ' +
  `(${ALLOWED_COLORS.join(', ')}), currentColor, transparent or inherit (phase-2.md §6.2)`;

/** Does this property take a color (so its value is searched for color values)? */
function takesColor(property) {
  const p = property.toLowerCase();
  return (
    isCustom(p) ||
    p.startsWith('-webkit-text-') ||
    p.endsWith('color') ||
    COLOR_NAMES.has(p) ||
    COLOR_FAMILIES.some((family) => p === family || p.startsWith(`${family}-`))
  );
}

/** A key written in code (backgroundColor, webkitFilter, 'border-color') as its CSS name. */
const cssName = (key) =>
  key.startsWith('--')
    ? key
    : key
        .replace(/^(webkit|moz|ms)(?=[A-Z])/, '-$1')
        .replace(/[A-Z]/g, (c) => `-${c}`)
        .toLowerCase();

/** A custom property (--x) or a preprocessor variable ($x): it holds anything. */
const isCustom = (p) => p.startsWith('--') || p.startsWith('$');

// ── Opacity, filters and blending ───────────────────────────────────────────

// opacity may also be used inside @keyframes; the others only in a disabled rule.
const OTHER_OPACITY_PROPERTIES = [
  'fill-opacity',
  'stroke-opacity',
  'stop-opacity',
  'flood-opacity',
];
const FILTER_PROPERTIES = new Set([
  'filter',
  '-webkit-filter',
  'backdrop-filter',
  '-webkit-backdrop-filter',
]);
const DISABLED_ONLY_PROPERTIES = new Set([
  ...OTHER_OPACITY_PROPERTIES,
  ...FILTER_PROPERTIES,
  'mix-blend-mode',
  'background-blend-mode',
]);
// The filter functions that don't draw a color (drop-shadow() does).
const FILTER_FUNCTIONS = new Set([
  'blur',
  'brightness',
  'contrast',
  'grayscale',
  'hue-rotate',
  'invert',
  'opacity',
  'saturate',
  'sepia',
]);
// SVG attributes that always fail, since an attribute has no selector to be disabled by.
const OPACITY_ATTRIBUTES = new Set(['opacity', 'filter', ...OTHER_OPACITY_PROPERTIES]);
const OPACITY_HINT =
  'it changes contrast where no check can see it; use it only in a @keyframes block (opacity) ' +
  'or in a :disabled or [aria-disabled="true"] rule (in CSS text, the values that change nothing, ' +
  'such as opacity: 1 and filter: none, pass anywhere)';

const isOpacityFamily = (p) => p === 'opacity' || DISABLED_ONLY_PROPERTIES.has(p);

// The value that leaves each property doing nothing. It can't hide a contrast problem, so it passes
// anywhere in CSS text (a reset such as `::placeholder { opacity: 1 }`, a `style` attribute, a CSS
// string in a script). A value set as a JavaScript value (`el.style.opacity = '1'`, a `:style`
// object) or in an `opacity="1"` attribute never reaches this check and still fails.
const NEUTRAL_VALUES = new Map([
  ...['opacity', ...OTHER_OPACITY_PROPERTIES].map((p) => [p, '1']),
  ...[...FILTER_PROPERTIES].map((p) => [p, 'none']),
  ['mix-blend-mode', 'normal'],
  ['background-blend-mode', 'normal'],
]);
const isNeutral = (p, value) =>
  NEUTRAL_VALUES.get(p) ===
  value
    .replace(/\s*!\s*important\s*$/i, '')
    .trim()
    .toLowerCase();

/** The selectors of a rule, split at the commas that are not inside (…) or […]. */
function splitSelectors(prelude) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < prelude.length; i += 1) {
    const c = prelude[i];
    if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) {
      parts.push(prelude.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(prelude.slice(from));
  return parts;
}

/** The index of the ')' that closes the '(' at `open`, or the end of the text. */
function closingParen(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')' && --depth === 0) return i;
  }
  return text.length;
}

const NAMES_DISABLED = /:disabled(?![\w-])|\[\s*aria-disabled\s*=\s*["']?true["']?(?:\s+i)?\s*\]/i;

/**
 * Does this selector say the element is disabled? A :not(…) says what it is not, so it is left
 * out; a list inside :is(), :where() or :has() that mentions disabled must have every part say so.
 */
function namesDisabled(selector) {
  let s = selector;
  for (let i = s.toLowerCase().indexOf(':not('); i !== -1; i = s.toLowerCase().indexOf(':not(')) {
    s = s.slice(0, i) + s.slice(closingParen(s, i + 4) + 1);
  }
  for (const m of s.matchAll(/:(?:is|where|has)\(/gi)) {
    const open = m.index + m[0].length - 1;
    const inside = s.slice(open + 1, closingParen(s, open));
    if (NAMES_DISABLED.test(inside) && !splitSelectors(inside).every(namesDisabled)) return false;
  }
  return NAMES_DISABLED.test(s);
}

/** Is this rule, or one around it, a disabled rule: every selector in its list says disabled? */
function inDisabledRule(context) {
  return context.some(
    (prelude) => !prelude.startsWith('@') && splitSelectors(prelude).every(namesDisabled),
  );
}

const inKeyframes = (context) =>
  context.some((prelude) => /^@(-webkit-)?keyframes\b/i.test(prelude));

/** May this property appear here? `context` is the rules and at-rules around the declaration. */
function opacityAllowed(property, context) {
  if (inDisabledRule(context)) return true;
  return property === 'opacity' && inKeyframes(context);
}

// ── Theme tokens: which kinds of token each property takes ──────────────────

const SIDES = [
  'top',
  'right',
  'bottom',
  'left',
  'block',
  'inline',
  'block-start',
  'block-end',
  'inline-start',
  'inline-end',
];
// What borders, column rules, fill and stroke take. A decorative token is a divider line that
// needs no contrast of its own.
const BORDER_KINDS = ['text', 'ui', 'decorative'];

/** property → the kinds of token it takes (a longhand or shorthand that holds a color). */
const ACCEPTS = new Map();
const accept = (kinds, ...properties) => {
  for (const property of properties) ACCEPTS.set(property, kinds);
};
accept(
  ['text'],
  'color',
  'caret-color',
  'text-decoration',
  'text-decoration-color',
  'text-emphasis',
  'text-emphasis-color',
  '-webkit-text-fill-color',
  '-webkit-text-stroke',
  '-webkit-text-stroke-color',
);
accept(['background'], 'background', 'background-color');
accept(
  BORDER_KINDS,
  'border',
  'border-color',
  ...SIDES.flatMap((side) => [`border-${side}`, `border-${side}-color`]),
  'column-rule',
  'column-rule-color',
  'fill',
  'stroke',
);
// A focus ring must reach 3:1 against its surroundings, so an outline takes no decorative token.
accept(['text', 'ui'], 'outline', 'outline-color');
accept([...BORDER_KINDS, 'shadow'], 'box-shadow');
accept(['ui'], 'accent-color');

/**
 * The kinds of token a property takes: a list of 'text', 'ui', 'decorative', 'background' and
 * 'shadow'. The list is empty when the property takes a color but no token (text-shadow,
 * stop-color, scrollbar-color, …: system colors only, until 2.5), and the answer is null when it
 * takes no color at all (border-radius, padding, font-family, a custom property, …).
 */
export function accepts(property) {
  const p = property.toLowerCase();
  // A custom property holds anything, and --link-color must not match "ends in color" below.
  if (isCustom(p)) return null;
  if (ACCEPTS.has(p)) return ACCEPTS.get(p);
  if (p === 'text-shadow' || p.endsWith('color')) return [];
  return null;
}

/** "text", "text or ui", "text, ui or decorative" */
function orList(kinds) {
  if (kinds.length === 1) return kinds[0];
  return `${kinds.slice(0, -1).join(', ')} or ${kinds.at(-1)}`;
}

/** What a property takes, for a message. */
const takesPhrase = (kinds) =>
  kinds === null || kinds.length === 0 ? 'no color token' : `${orList(kinds)} tokens`;

/** Does the property hold nothing but a color, so that a size or a font in it is a mistake? */
function holdsOnlyColor(property) {
  const p = property.toLowerCase();
  if (isCustom(p)) return false;
  return p.endsWith('color') || p === 'fill' || p === 'stroke';
}

/**
 * Is this token (a custom property used as var(--name)) fine in this property? Returns null, or a
 * message saying what is wrong. `tokens` maps each theme token's name to its kind: 'text', 'ui',
 * 'decorative' or 'background' (a color), 'shadow', or 'non-color' (tokenKinds() builds it).
 */
export function tokenProblem(property, name, tokens) {
  // The brand's tokens are allowed only in the version badge; checkColors() enforces that.
  if (name.startsWith('--chapelcore-')) return null;
  const kind = tokens.get(name);
  const wanted = accepts(property);
  if (kind === undefined) {
    // A --theme- name no theme declares is a typo, wherever it is used.
    if (name.startsWith(`--${PREFIX}-`)) {
      return `"${name}" is not declared by every theme (is it spelled right?)`;
    }
    if (wanted === null) return null;
    return `"${name}" is not a theme token; ${property} takes ${takesPhrase(wanted)}`;
  }
  if (kind === 'non-color') {
    return holdsOnlyColor(property)
      ? `"${name}" is not a color; ${property} takes only a color`
      : null;
  }
  if ((wanted ?? []).includes(kind)) return null;
  return `"${name}" is a ${kind} token; ${property} takes ${takesPhrase(wanted)}`;
}

// ── The theme's tokens ──────────────────────────────────────────────────────

/** The kinds of the tokens one theme declares, as a Map from name to kind. */
function themeKinds({ tokens, css }) {
  const kinds = new Map();
  const declared = new Set(css.match(/--[a-z0-9-]+(?=\s*:)/g) ?? []);
  for (const name of declared) {
    if (!name.startsWith(`--${PREFIX}-`)) continue;
    const key = name.slice(`--${PREFIX}-`.length);
    const shadowKey = key.startsWith('shadow-') ? key.slice('shadow-'.length) : null;
    if (tokens.color && Object.hasOwn(tokens.color, key)) {
      kinds.set(name, tokens.color[key].role);
    } else if (shadowKey !== null && tokens.shadow && Object.hasOwn(tokens.shadow, shadowKey)) {
      kinds.set(name, 'shadow');
    } else {
      kinds.set(name, 'non-color');
    }
  }
  return kinds;
}

/**
 * The tokens every theme declares, as a Map from name to kind. `themes` is a list of
 * { name, tokens (the parsed tokens.json), css (the text of tokens.css) }. A name some themes
 * don't declare is left out, so a component works under every theme; a token with different roles
 * in two themes stops the check.
 */
export function tokenKinds(themes) {
  const all = themes.map((theme) => ({ name: theme.name, kinds: themeKinds(theme) }));
  const first = new Map(); // name → { kind, theme } of the first theme that declares it
  for (const { name: theme, kinds } of all) {
    for (const [name, kind] of kinds) {
      const seen = first.get(name);
      if (seen === undefined) first.set(name, { kind, theme });
      else if (seen.kind !== kind) {
        throw new Error(
          `${name} is a ${seen.kind} token in theme "${seen.theme}" ` +
            `but a ${kind} token in "${theme}"`,
        );
      }
    }
  }
  const shared = new Map();
  for (const [name, { kind }] of first) {
    if (all.every(({ kinds }) => kinds.has(name))) shared.set(name, kind);
  }
  return shared;
}

/** Reads the themes under libs/shared/theme: the folders with a tokens.json and a tokens.css. */
export function loadThemes(root) {
  const dir = join(root, 'libs/shared/theme');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({
      name: entry.name,
      json: join(dir, entry.name, 'tokens.json'),
      css: join(dir, entry.name, 'tokens.css'),
    }))
    .filter((theme) => existsSync(theme.json) && existsSync(theme.css))
    .map((theme) => ({
      name: theme.name,
      tokens: JSON.parse(readFileSync(theme.json, 'utf8')),
      css: readFileSync(theme.css, 'utf8'),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ── Which files are checked ─────────────────────────────────────────────────

/**
 * Is this repository path (relative to the root, with forward slashes) checked? The apps, the
 * component library and the theme's hand-written files are; a theme's generated files and logos,
 * the brand kits, scripts and everything that isn't code are not.
 */
export function isChecked(path) {
  if (!/\.(vue|html|svg|css|ts|js|mjs)$/.test(path)) return false;
  if (/^apps\/[^/]+\/nuxt\//.test(path) || path.startsWith('libs/ts/vue/ui/')) return true;
  if (!path.startsWith('libs/shared/theme/')) return false;
  const [folder, second, ...rest] = path.slice('libs/shared/theme/'.length).split('/');
  const generated =
    folder !== 'css' && rest.length === 0 && ['tokens.css', 'swatches.css'].includes(second);
  const logo = folder !== 'css' && second === 'logo';
  return !generated && !logo;
}

// ── Reading values ──────────────────────────────────────────────────────────

/** The problems in one color-taking value: [offset within the value, what was found]. */
function valueProblems(value) {
  const found = [];
  const v = value.replace(/!important/gi, (m) => ' '.repeat(m.length));
  let i = 0;
  while (i < v.length) {
    const c = v[i];
    if (/[\s,/()]/.test(c)) {
      i += 1;
      continue;
    }
    if (c === '"' || c === "'") {
      const end = v.indexOf(c, i + 1);
      i = end === -1 ? v.length : end + 1;
      continue;
    }
    const rest = v.slice(i, i + 200);
    const hex = /^#[0-9a-f]{3,8}\b/i.exec(rest);
    if (hex) {
      found.push([i, hex[0]]);
      i += hex[0].length;
      continue;
    }
    const fn = /^(-?[a-z][\w-]*)\(/i.exec(rest);
    if (fn) {
      const name = fn[1].toLowerCase();
      if (ALLOWED_FUNCTIONS.has(name)) {
        i += fn[0].length; // its arguments are checked like the rest of the value
        continue;
      }
      let depth = 0;
      let j = i + fn[1].length;
      for (; j < v.length; j += 1) {
        if (v[j] === '(') depth += 1;
        else if (v[j] === ')' && --depth === 0) break;
      }
      if (name !== 'url') found.push([i, `${fn[1]}()`]);
      i = j + 1;
      continue;
    }
    const number = /^[+-]?\.?\d[\w.%]*/.exec(rest);
    if (number) {
      i += number[0].length;
      continue;
    }
    const word = /^-{0,2}[a-z][\w-]*/i.exec(rest);
    if (word) {
      if (!word[0].startsWith('--') && !ALLOWED_WORDS.has(word[0].toLowerCase())) {
        found.push([i, word[0]]);
      }
      i += word[0].length;
      continue;
    }
    found.push([i, c]);
    i += 1;
  }
  return found;
}

/**
 * Calls report(offset, property, value, context) for each declaration in CSS (rules or a list).
 * `context` lists the rules and at-rules around it, outermost first: ['.btn', '&:disabled'].
 */
function cssDeclarations(css, report) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const context = [];
  let start = 0;
  let depth = 0;
  let quote = null;
  const flush = (end) => {
    const statement = text.slice(start, end);
    const colon = statement.indexOf(':');
    if (colon === -1) return;
    const property = statement.slice(0, colon).trim();
    if (!/^(--|\$)?[A-Za-z-][\w-]*$/.test(property)) return;
    const raw = statement.slice(colon + 1);
    report(
      start + colon + 1 + (raw.length - raw.trimStart().length),
      property,
      raw.trim(),
      context,
    );
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quote) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '(') {
      depth += 1;
    } else if (c === ')') {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0 && c === ';') {
      flush(i);
      start = i + 1;
    } else if (depth === 0 && c === '}') {
      flush(i);
      context.pop();
      start = i + 1;
    } else if (depth === 0 && c === '{') {
      context.push(text.slice(start, i).trim()); // a selector or an at-rule
      start = i + 1;
    }
  }
  flush(text.length);
}

/**
 * Reports a --theme-* or --chapelcore-* property being declared. Only the theme's generated files
 * and the brand kits declare them. Outside the version badge a --chapelcore- name is already
 * reported by the text search in checkColors(), so only the badge is looked at here.
 */
function checkDeclared(p, at, env) {
  const declared = /^--(theme|chapelcore)-/.exec(p);
  if (declared && (declared[1] === 'theme' || env.file === BADGE_FILE)) {
    env.problem(
      at,
      p,
      `"${p}" is declared here; only the theme's generated files and the brand kits ` +
        `declare --${declared[1]}-* properties`,
      p,
    );
  }
}

/** The text of a value without its strings and url(…), which can hold any word. */
const withoutStringsAndUrls = (value) =>
  value.replace(/url\([^)]*\)|"[^"]*"|'[^']*'/gi, (m) => ' '.repeat(m.length));

/**
 * Checks one declaration: `property: value`, found at `at`. `context` is the rules around it
 * (empty in a style attribute, a script or an SVG attribute).
 */
function checkDeclaration(property, value, at, context, env) {
  const p = property.toLowerCase();
  const where = `${p}: ${value}`;
  checkDeclared(p, at, env);

  if (isOpacityFamily(p)) {
    if (isNeutral(p, value)) {
      // opacity: 1, filter: none, mix-blend-mode: normal: nothing to check
    } else if (!opacityAllowed(p, context)) {
      env.badValue(at, p, where, p, OPACITY_HINT);
    } else if (FILTER_PROPERTIES.has(p)) {
      for (const m of value.matchAll(/([a-z][\w-]*)\(/gi)) {
        const name = m[1].toLowerCase();
        if (!FILTER_FUNCTIONS.has(name) && !ALLOWED_FUNCTIONS.has(name)) {
          env.badValue(
            at + m.index,
            `${m[1]}()`,
            where,
            p,
            'only filter functions that draw no color (grayscale(), blur(), …) are allowed',
          );
        }
      }
    }
  } else if (takesColor(p)) {
    for (const [offset, what] of valueProblems(value)) env.badValue(at + offset, what, where, p);
    if (p === 'background' || p === 'background-color') {
      const current = /\bcurrentcolor\b/i.exec(withoutStringsAndUrls(value));
      if (current) {
        env.problem(
          at + current.index,
          'currentColor',
          `"currentColor" in ${where}; a background can't take the text color, ` +
            'use a background token',
          p,
        );
      }
    }
  }

  for (const m of value.matchAll(/var\(\s*(--[\w-]+)/gi)) {
    const problem = tokenProblem(p, m[1], env.tokens);
    if (problem) env.problem(at + m.index, m[1], `${problem} (in ${where})`, p);
  }
}

function checkCss(css, offset, env) {
  cssDeclarations(css, (at, property, value, context) =>
    checkDeclaration(property, value, offset + at, context, env),
  );
}

/**
 * Reads code once, without regular expressions that could backtrack: returns the code with
 * comments blanked, and its string literals (offset of the opening quote, text, and whether
 * it is a template literal with `${…}` parts, which are replaced by COMPUTED).
 */
function scanCode(code) {
  const chars = [...code];
  const strings = [];
  let i = 0;
  while (i < chars.length) {
    const c = chars[i];
    const next = chars[i + 1];
    if (c === '/' && next === '/') {
      while (i < chars.length && chars[i] !== '\n') chars[i++] = ' ';
    } else if (c === '/' && next === '*') {
      while (i < chars.length && !(chars[i] === '*' && chars[i + 1] === '/')) {
        if (chars[i] !== '\n') chars[i] = ' ';
        i += 1;
      }
      if (i < chars.length) chars[i] = chars[i + 1] = ' ';
      i += 2;
    } else if (c === '"' || c === "'" || c === '`') {
      const start = i;
      let text = '';
      i += 1;
      while (i < chars.length && chars[i] !== c && (c === '`' || chars[i] !== '\n')) {
        if (chars[i] === '\\') {
          text += chars[i + 1] ?? '';
          i += 2;
        } else if (c === '`' && chars[i] === '$' && chars[i + 1] === '{') {
          let depth = 0;
          for (; i < chars.length; i += 1) {
            if (chars[i] === '{') depth += 1;
            else if (chars[i] === '}' && --depth === 0) break;
          }
          text += COMPUTED;
          i += 1;
        } else {
          text += chars[i++];
        }
      }
      strings.push({ start, end: i, text });
      i += 1;
    } else {
      i += 1;
    }
  }
  return { masked: chars.join(''), strings };
}

/** The [from, to) ranges of the objects written after `style:` in code. */
function styleObjects(masked, strings) {
  // Braces inside strings don't count, so blank the strings first.
  const chars = [...masked];
  for (const { start, end } of strings) chars.fill(' ', start + 1, Math.min(end, chars.length));
  const code = chars.join('');
  const ranges = [];
  let covered = 0;
  for (const m of code.matchAll(/\bstyle\s*:\s*\{/g)) {
    if (m.index < covered) continue; // inside an object already found
    const from = m.index + m[0].length;
    let depth = 1;
    let i = from;
    for (; i < code.length && depth > 0; i += 1) {
      if (code[i] === '{') depth += 1;
      else if (code[i] === '}') depth -= 1;
    }
    ranges.push([from, i]);
    covered = i;
  }
  return ranges;
}

// A value in code that is not a color: a number, a boolean, a function, or a type
// (`color: string`, `filter: Filter)`).
const NOT_A_COLOR = [
  /^-?\.?\d/,
  /^(true|false)\b/,
  /^(\([^()]*\)|[\w$]+)\s*=>/,
  /^function\b/,
  /^(string|number|boolean|null|undefined|unknown|never)\b/,
  /^[A-Z][a-z]\w*(\[\])?\s*([|;,)}]|$)/,
];

/**
 * Checks script code (.ts, .js, a Vue <script>, a bound attribute) found at `offset`. In a
 * `:style` binding the whole code is a style (`styleCode`); elsewhere only what sits under a
 * `style:` key, after `.style.` or in setProperty() is.
 */
function checkCode(code, offset, env, styleCode = false) {
  const { masked, strings } = scanCode(code);
  const stringAt = new Map(strings.map((s) => [s.start, s]));
  const styles = styleObjects(masked, strings);
  // CSS written inside strings, e.g. a head style in nuxt.config.ts
  for (const s of strings) {
    if (s.text.includes(':')) checkCss(s.text, offset + s.start + 1, env);
  }
  // a style property set to `at` in the code
  const checkValue = (property, at, isStyle) => {
    const css = cssName(property);
    checkDeclared(css, offset + at, env);
    if (isOpacityFamily(css)) {
      // Not a style when it is a plain object ({ filter: 'pending' }); a style never counts as
      // disabled, since code has no selector.
      if (isStyle) env.badValue(offset + at, css, `${css}: …`, css, OPACITY_HINT);
      return;
    }
    if (!takesColor(css)) return;
    const lead = /^\s*/.exec(masked.slice(at, at + 200))[0].length;
    const s = stringAt.get(at + lead);
    if (s !== undefined) {
      checkDeclaration(css, s.text, offset + s.start + 1, [], env);
      return;
    }
    const expression = /^[^,;}\n]*/.exec(masked.slice(at + lead, at + lead + 200))[0].trim();
    if (
      NOT_A_COLOR.some((pattern) => pattern.test(expression)) ||
      /^--(theme|chapelcore)-/.test(css)
    )
      return;
    env.problem(
      offset + at + lead,
      expression,
      `"${expression}" in ${css}: a color computed in code can't be checked; write a theme ` +
        'token or an allowed system color as a string',
      css,
    );
  };
  // object properties: { color: 'red' }, { 'background-color': x }
  for (const m of masked.matchAll(/(?<=^|[{,(\s])(['"]?)([A-Za-z$-][\w$-]*)\1[ \t]*:(?!:)/gm)) {
    const inStyle = styleCode || styles.some(([from, to]) => m.index >= from && m.index < to);
    checkValue(m[2], m.index + m[0].length, inStyle);
  }
  // shorthand keys in a style: { opacity }, { color } (the value is computed in code)
  for (const m of masked.matchAll(/(?<=[{,]\s*)([A-Za-z$][\w$]*)(?=\s*[,}])/g)) {
    if (!(styleCode || styles.some(([from, to]) => m.index >= from && m.index < to))) continue;
    const css = cssName(m[1]);
    if (isOpacityFamily(css)) env.badValue(offset + m.index, css, `${css}: …`, css, OPACITY_HINT);
    else if (takesColor(css)) {
      env.problem(
        offset + m.index,
        m[1],
        `"${m[1]}" in ${css}: a color computed in code can't be checked; write a theme ` +
          'token or an allowed system color as a string',
        css,
      );
    }
  }
  // el.style.color = …
  for (const m of masked.matchAll(/\.style\.([A-Za-z]+)[ \t]*=(?!=)/g)) {
    checkValue(m[1], m.index + m[0].length, true);
  }
  // el.style.setProperty('color', …)
  for (const m of masked.matchAll(/\.setProperty\(\s*/g)) {
    const name = stringAt.get(m.index + m[0].length);
    if (name === undefined) continue;
    const comma = /^\s*,/.exec(masked.slice(name.end + 1, name.end + 50));
    if (comma) checkValue(name.text, name.end + 1 + comma[0].length, true);
  }
}

/** Is the tag around `index` a component (<MyIcon>, <my-icon>) rather than an element (<svg>)? */
function isComponentAt(markup, index) {
  const tag = /^<([A-Za-z][\w:.-]*)/.exec(markup.slice(markup.lastIndexOf('<', index)));
  return tag !== null && /^[A-Z]|-/.test(tag[1]);
}

/** Checks a template (.vue, .html, .svg): <style>, <script>, and style and color attributes. */
function checkMarkup(text, env) {
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  const markup = text.replace(/<!--[\s\S]*?-->/g, blank);
  for (const m of markup.matchAll(/<(style|script)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
    const bodyAt = m.index + m[0].indexOf('>') + 1;
    if (m[1].toLowerCase() === 'script') {
      checkCode(m[3], bodyAt, env);
      continue;
    }
    const lang = /\blang\s*=\s*["']([^"']+)["']/.exec(m[2]);
    if (lang && lang[1].toLowerCase() !== 'css') {
      env.problem(
        m.index,
        `lang="${lang[1]}"`,
        `"lang="${lang[1]}"" on <style>: a <style> in another language can't be checked; ` +
          'write plain CSS',
      );
      continue;
    }
    checkCss(m[3], bodyAt, env);
  }
  const outside = markup.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, blank);
  const attribute =
    /\s(:|v-bind:)?([\w-]+)(?:\.\w+)*\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const m of outside.matchAll(attribute)) {
    const value = m[3] ?? m[4] ?? m[5];
    const at = m.index + m[0].length - value.length - (m[5] === undefined ? 1 : 0);
    const bound = m[1] !== undefined;
    const name = m[2].toLowerCase();
    if (name === 'v-bind') {
      checkCode(value, at, env); // v-bind="{ style: …, fill: … }"
    } else if (name === 'style') {
      if (bound) checkCode(value, at, env, true);
      else checkCss(value, at, env);
    } else if (OPACITY_ATTRIBUTES.has(name)) {
      // A component's prop may be called opacity or filter; only an element's attribute is a style.
      if (!isComponentAt(outside, m.index)) {
        env.badValue(at, name, `${name}="${value}"`, name, OPACITY_HINT);
      }
    } else if (COLOR_ATTRIBUTES.has(name)) {
      if (bound) {
        checkCode(`${name}: ${value}`, at - name.length - 2, env);
      } else {
        checkDeclaration(COLOR_ATTRIBUTES.get(name), value, at, [], env);
      }
    }
  }
}

/**
 * The problems in one file, as messages `file:line: …`. `source` is the file's text, `file` its
 * path relative to the repository root, and `tokens` what tokenKinds() returns.
 */
export function checkColors(source, file, tokens) {
  const text = source.replace(/^\uFEFF/, '');
  const lineStarts = [0];
  for (let i = 0; i < text.length; i += 1) if (text[i] === '\n') lineStarts.push(i + 1);
  const lineAt = (offset) => {
    let low = 0;
    let high = lineStarts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (lineStarts[mid] <= offset) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };
  const problems = [];
  const seen = new Set();
  // One problem per line, thing found and property.
  const report = (offset, what, message, property = '') => {
    const line = lineAt(offset);
    const key = `${line}\u0000${what.toLowerCase()}\u0000${property.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    problems.push({ line, message: `${file}:${line}: ${message}` });
  };
  const env = {
    file,
    tokens,
    problem: report,
    // A raw color (or anything else found in a value) with the hint on how to fix it.
    badValue: (offset, what, where, property = '', hint = HINT) =>
      report(offset, what, `"${what}" in ${where.replace(/\s+/g, ' ')}; ${hint}`, property),
  };
  // The brand's tokens and the swatch sheet are found as text, wherever they appear.
  if (file !== BADGE_FILE) {
    for (const m of text.matchAll(/--chapelcore-[\w-]*/g)) {
      report(
        m.index,
        m[0],
        `"${m[0]}" is a brand token; only ${BADGE_FILE} may use --chapelcore-* properties`,
      );
    }
  }
  if (file !== DESIGN_FILE) {
    for (const m of text.matchAll(/cc-design-swatch-[\w-]*|swatches\.css/g)) {
      report(
        m.index,
        m[0],
        `"${m[0]}" is for the design page; only ${DESIGN_FILE} may use the swatch classes ` +
          'and swatches.css',
      );
    }
  }
  if (/\.(vue|html|svg)$/.test(file)) checkMarkup(text, env);
  else if (file.endsWith('.css')) checkCss(text, 0, env);
  else checkCode(text, 0, env);
  return problems.sort((a, b) => a.line - b.line).map((p) => p.message);
}

function main() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  let tokens;
  try {
    const themes = loadThemes(root);
    if (themes.length === 0) {
      console.error('No theme found under libs/shared/theme, so no token could be checked.');
      process.exitCode = 1;
      return;
    }
    tokens = tokenKinds(themes);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  const files = execFileSync('git', ['ls-files', '-z', '--', 'apps', 'libs'], {
    cwd: root,
    encoding: 'utf8',
  })
    .split('\0')
    .filter((file) => file && isChecked(file));
  if (files.length === 0) {
    console.error('No files to check under apps/ or libs/ (git ls-files); is this a git checkout?');
    process.exitCode = 1;
    return;
  }
  const problems = files.flatMap((file) =>
    checkColors(readFileSync(join(root, file), 'utf8'), file, tokens),
  );
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    console.error(`\n${problems.length} problem(s) with colors. See docs/plans/phase-2.md §6.2.`);
    process.exitCode = 1;
  } else {
    console.log(`Every color comes from the theme (${files.length} files checked).`);
  }
}

// Run the repo check only when executed directly, not when the tests import it.
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
