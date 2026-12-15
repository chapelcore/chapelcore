<!--
  README.md — what a church theme is and what its tokens.json holds.
  Why: tokens.json is edited by hand and can't carry comments, so its shape is written down here for
  anyone changing a color or adding a token.
  Connects to: docs/plans/phase-2.md §4 (Libby's palette, tokens and pairs) and §6.1 (the theme
  package); PLAN.md D22 (plain CSS with semantic tokens from one JSON file per theme);
  libs/shared/brand/README.md (ChapelCore's own brand, which is not a church theme).
-->

# @chapelcore/theme

A church's look: its colors, fonts, type sizes, spacing, corner radii, shadows and motion. Each theme
is one folder; the only one so far is [`libby/`](libby/), Libby Church of the Nazarene's theme
(forest green, Kootenai teal, stained-glass gold, teal-tinted charcoal, warm river stone).

This is not ChapelCore's own brand: that lives in [`libs/shared/brand/`](../brand/README.md) and is
used only on ChapelCore's own screens.

| Path | What it is |
|---|---|
| `libby/tokens.json` | Libby's theme as data. The only place its colors are written |
| `libby/tokens.css` | Generated: every semantic color and every other value as a `--theme-*` custom property (below) |
| `libby/pairs.json` | Generated: every approved pair with its role, minimum and light and dark contrast ratio |
| `libby/swatches.css` | Generated: one `.cc-design-swatch-<family>-<step>` class per palette color, for the `/design` page only |

The package exports the three generated files (`@chapelcore/theme/libby/tokens.css`, and so on).

## The generated files

`pnpm theme:build` writes them from `tokens.json` for every theme folder; never edit them by hand.
`pnpm theme:build --check` changes nothing and fails when one is missing or out of date. When any theme
breaks a rule of the contrast gate (`pnpm check:contrast`) or a rule below, nothing is written for any
theme.

In `tokens.css`:

- **Names:** a color token becomes `--theme-<token>` (`--theme-link`); every other value becomes
  `--theme-<group>-<name>` (`--theme-font-ui`, `--theme-space-4`, `--theme-shadow-soft`), and each type
  step two properties: `--theme-text-<step>` (the size) and `--theme-text-<step>-line-height`. A name
  written twice stops the build, and names hold only lowercase letters, digits and hyphens.
- **Light and dark:** `:root` holds the light colors and every other value. The dark colors apply when
  the system is dark, unless the page sets `data-theme="light"` on `<html>`, and always when it sets
  `data-theme="dark"`. Each choice also sets `color-scheme`, so native inputs and scroll bars follow it.
- **No palette colors:** the palette never becomes a custom property, so a component can only reach a
  color through a semantic token. Every palette color must be an opaque `#rrggbb` value, and family and
  step names hold only lowercase letters and digits, whether a token uses them or not.
- **Values:** each group holds one kind of value, and the build refuses anything else, so no value can
  end its declaration early:
  - `space`, `radius` and each type step's `size`: a length (`0`, or a number in `rem`, `em` or `px`);
  - a type step's `lineHeight`: a length or a plain number;
  - `font`: a list of font names, quoted (`'DM Sans'`, `"DM Sans"`) or plain (`Georgia`, `system-ui`);
  - `motion`: a time (`0.4s`, `150ms`), an easing (`ease-out`, `cubic-bezier(…)`) or a length;
  - `shadow`: one or more shadows, each two offsets, an optional blur (never negative) and spread, and
    an `rgba()` color whose alpha is below 1.

  Only shadows hold a color value. A plain font name can be any word, but it is only a font name.

## What `tokens.json` holds

| Key | What it is |
|---|---|
| `prefix` | `theme`, the start of every CSS custom property name |
| `palette` | The raw colors: family → step → hex (`"forest": { "500": "#2d6a4f" }`), or family → hex for a single color (`"white": "#ffffff"`). Family names have no hyphen |
| `color` | The semantic color tokens (below) |
| `font` | Font stacks: `display` (headings), `body` (running text, scripture), `ui` (navigation, buttons, labels) |
| `text` | The type scale: each step's `size` and `lineHeight` |
| `space` | Spacing steps in quarters of a rem: `4` is 1rem, `1-5` is 0.375rem |
| `radius`, `shadow`, `motion` | Corner radii, box shadows, and the fade animations' durations, easing and distance |

Each color token has:

| Field | What it is |
|---|---|
| `light`, `dark` | The color in each mode, as a palette reference: `forest-500` (family and step) or `white` (a single color). Never a hex code |
| `role` | `text`, `ui`, `background` or `decorative` (below) |
| `on` | For `text` and `ui` tokens: the `background` tokens it may sit on |
| `use` | Where the token is used |

| Role | What it is for | Contrast needed against each token in `on` (WCAG 2.x) |
|---|---|---|
| `text` | Text | 4.5:1 |
| `ui` | Control borders, the focus ring, the current-item marker | 3:1 |
| `background` | Something other tokens sit on | — |
| `decorative` | Rules, ornaments, card lines: never text, and never the only sign of anything | none |

Shadows are the only values with a transparent color.
