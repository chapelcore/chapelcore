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

The package exports nothing yet.

| Path | What it is |
|---|---|
| `libby/tokens.json` | Libby's theme as data. The only place its colors are written |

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
