// contrast.mjs — the WCAG 2.x contrast ratio and the rules a theme's color tokens must follow.
// Why: CLAUDE.md step 8 requires WCAG AA contrast in light and dark mode. A theme approves each
// text-and-background pair by listing it, and this module computes and checks every listed pair,
// so an unreadable combination fails before any page uses it (docs/plans/phase-2.md §6.2).
// How it connects: scripts/check-contrast.mjs (`pnpm check:contrast`) runs these checks over
// every theme in libs/shared/theme and every brand kit in libs/shared/brand; the shape of a
// theme's tokens.json is described in libs/shared/theme/README.md. Node built-ins only.
// Tested by scripts/check-contrast.test.mjs.

/** The roles a color token may have. */
export const ROLES = ['text', 'ui', 'background', 'decorative'];

/** The contrast a token of each role needs against every background in its `on` list. */
export const MINIMUM = { text: 4.5, ui: 3 };

/** Every color token has a value in each mode. */
export const MODES = ['light', 'dark'];

/**
 * The brand kits' tokens.json have no roles or `on` lists, so their pairs are fixed here:
 * [foreground, background, role].
 */
export const BRAND_PAIRS = [
  ['text', 'surface', 'text'],
  ['text', 'surface-raised', 'text'],
  ['text-muted', 'surface', 'text'],
  ['text-muted', 'surface-raised', 'text'],
  ['link', 'surface', 'text'],
  ['link', 'surface-raised', 'text'],
  ['on-primary', 'brand-primary', 'text'],
  ['focus', 'surface', 'ui'],
  ['focus', 'surface-raised', 'ui'],
  ['border', 'surface', 'ui'],
  ['border', 'surface-raised', 'ui'],
];

const OPAQUE_HEX = /^#[0-9a-f]{6}$/i;

/** Is this an opaque `#rrggbb` hex color, written as a string? */
export function isOpaqueHex(value) {
  return typeof value === 'string' && OPAQUE_HEX.test(value);
}

/** Is this a JSON object (not null, not an array)? */
export function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The minimum contrast for a role, or undefined for a role that has none (or isn't a role). */
export function minimumFor(role) {
  return typeof role === 'string' && Object.hasOwn(MINIMUM, role) ? MINIMUM[role] : undefined;
}

/**
 * A ratio for display, rounded to two decimals. A failing ratio that would round up to its
 * minimum is rounded down instead, so a failure never shows the number it missed (4.497 against
 * 4.5 shows as 4.49, not 4.50).
 */
export function formatRatio(ratio, minimum = 0) {
  const shown = ratio.toFixed(2);
  return ratio < minimum && Number(shown) >= minimum
    ? (Math.floor(ratio * 100) / 100).toFixed(2)
    : shown;
}

/**
 * The hex color a palette reference names: `forest-500` (family and step) or `white` (a family
 * that is a single color). Undefined when the palette has no such color, or when the value isn't
 * an opaque `#rrggbb` hex.
 */
export function resolve(palette, reference) {
  if (!isObject(palette) || typeof reference !== 'string') return undefined;
  const dash = reference.indexOf('-');
  const family = dash === -1 ? reference : reference.slice(0, dash);
  if (!Object.hasOwn(palette, family)) return undefined;
  const value =
    dash === -1
      ? palette[family]
      : isObject(palette[family]) && Object.hasOwn(palette[family], reference.slice(dash + 1))
        ? palette[family][reference.slice(dash + 1)]
        : undefined;
  return isOpaqueHex(value) ? value : undefined;
}

/** The message for a value that doesn't name an opaque palette color. */
export function valueProblem(where, value) {
  return value === undefined
    ? `${where}: missing`
    : `${where}: ${JSON.stringify(value)} is not a palette color (such as forest-500 or white)`;
}

/** The message for a pair below its minimum. */
export function pairProblem({ foreground, background, mode, minimum, ratio }) {
  return `${foreground} on ${background} (${mode}): ${formatRatio(ratio, minimum)}:1, needs ${minimum}:1`;
}

/**
 * A color's relative luminance, from 0 (black) to 1 (white), by the WCAG 2.x formula:
 * each sRGB channel is linearized, then weighted by how bright the eye sees it.
 */
export function relativeLuminance(hex) {
  const channel = (start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** The contrast ratio of two colors, from 1 (the same) to 21 (black on white), in either order. */
export function contrastRatio(hexA, hexB) {
  const a = relativeLuminance(hexA);
  const b = relativeLuminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * Every approved pair in a theme, in each mode, with its unrounded ratio: one entry per text or
 * ui token, per background token in its `on` list, per mode. Anything that doesn't fit (an `on`
 * entry that isn't a background token, a color that doesn't resolve) is left out here, and
 * themeProblems() reports it.
 */
export function themePairs(tokens) {
  const color = isObject(tokens) && isObject(tokens.color) ? tokens.color : {};
  const pairs = [];
  for (const [foreground, token] of Object.entries(color)) {
    const minimum = isObject(token) ? minimumFor(token.role) : undefined;
    if (minimum === undefined || !Array.isArray(token.on)) continue;
    for (const background of new Set(token.on)) {
      if (!isObject(color[background]) || color[background].role !== 'background') continue;
      for (const mode of MODES) {
        const fg = resolve(tokens.palette, token[mode]);
        const bg = resolve(tokens.palette, color[background][mode]);
        if (fg === undefined || bg === undefined) continue;
        const ratio = contrastRatio(fg, bg);
        pairs.push({ foreground, background, mode, role: token.role, minimum, ratio });
      }
    }
  }
  return pairs;
}

/** Everything wrong with a theme's palette and color tokens, one message each; empty when it passes. */
export function themeProblems(tokens) {
  if (!isObject(tokens) || !isObject(tokens.palette) || !isObject(tokens.color)) {
    return ['a theme needs a "palette" object and a "color" object'];
  }
  const problems = [];
  for (const family of Object.keys(tokens.palette)) {
    if (family.includes('-')) problems.push(`palette.${family}: a family name has no hyphen`);
  }
  for (const [name, token] of Object.entries(tokens.color)) {
    if (!isObject(token)) {
      problems.push(`color.${name}: must be an object`);
      continue;
    }
    if (!ROLES.includes(token.role)) {
      problems.push(`color.${name}: role must be one of ${ROLES.join(', ')}`);
    }
    for (const mode of MODES) {
      if (resolve(tokens.palette, token[mode]) === undefined) {
        problems.push(valueProblem(`color.${name}.${mode}`, token[mode]));
      }
    }
    const minimum = minimumFor(token.role);
    const on = Array.isArray(token.on) ? token.on : [];
    if (minimum !== undefined && on.length === 0) {
      problems.push(`color.${name}: a ${token.role} token needs a non-empty "on" list`);
    }
    if (minimum === undefined && token.on !== undefined) {
      problems.push(`color.${name}: only text and ui tokens have an "on" list`);
    }
    if (minimum !== undefined) {
      for (const background of new Set(on.filter((entry, i) => on.indexOf(entry) !== i))) {
        problems.push(`color.${name}.on: ${JSON.stringify(background)} is listed twice`);
      }
      for (const background of on) {
        if (tokens.color[background]?.role !== 'background') {
          problems.push(
            `color.${name}.on: ${JSON.stringify(background)} is not a background token`,
          );
        }
      }
    }
  }
  for (const pair of themePairs(tokens)) {
    if (pair.ratio < pair.minimum) problems.push(pairProblem(pair));
  }
  return problems;
}

/** Every fixed pair in a brand kit, in each mode, with its ratio (the kits hold hex values). */
export function brandPairs(kit) {
  const color = isObject(kit) && isObject(kit.color) ? kit.color : {};
  const pairs = [];
  for (const [foreground, background, role] of BRAND_PAIRS) {
    for (const mode of MODES) {
      const fg = color[foreground]?.[mode];
      const bg = color[background]?.[mode];
      if (!isOpaqueHex(fg) || !isOpaqueHex(bg)) continue;
      const minimum = MINIMUM[role];
      pairs.push({ foreground, background, mode, role, minimum, ratio: contrastRatio(fg, bg) });
    }
  }
  return pairs;
}

/** Everything wrong with a brand kit's fixed pairs; empty when it passes. */
export function brandProblems(kit) {
  const color = isObject(kit) && isObject(kit.color) ? kit.color : {};
  const problems = [];
  const names = new Set(
    BRAND_PAIRS.flatMap(([foreground, background]) => [foreground, background]),
  );
  for (const name of names) {
    for (const mode of MODES) {
      const value = color[name]?.[mode];
      if (!isOpaqueHex(value)) {
        problems.push(
          value === undefined
            ? `color.${name}.${mode}: missing`
            : `color.${name}.${mode}: ${JSON.stringify(value)} is not an opaque #rrggbb color`,
        );
      }
    }
  }
  if (problems.length > 0) return problems;
  for (const pair of brandPairs(kit)) {
    if (pair.ratio < pair.minimum) problems.push(pairProblem(pair));
  }
  return problems;
}
