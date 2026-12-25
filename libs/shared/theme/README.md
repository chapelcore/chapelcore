<!--
  README.md — what a church theme is and what its tokens.json holds.
  Why: tokens.json is edited by hand and can't carry comments, so its shape is written down here for
  anyone changing a color or adding a token.
  Connects to: docs/plans/phase-2.md §4 (Libby's palette, tokens and pairs), §6.1 (the theme
  package) and §6.2 (the contrast gate and the color check); PLAN.md D22 (plain CSS with semantic
  tokens from one JSON file per theme); libs/shared/brand/README.md (ChapelCore's own brand, which is not a church theme).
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
breaks a rule of the contrast check (`pnpm check:contrast`) or a rule below, nothing is written for any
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

## The checks

Three commands keep the theme and everything that uses it honest; the `contrast` CI job runs them in
this order:

| Command | What it checks |
|---|---|
| `pnpm theme:build --check` | The generated files are current |
| `pnpm check:contrast` | Every approved pair meets its minimum in light and dark mode, for every theme and every brand kit |
| `pnpm check:colors` | No color outside the theme, and each token in a property that takes its role |

## Using the tokens

Pages and components write `var(--theme-<token>)`, never a color. `pnpm check:colors` reads every
`.vue`, `.html`, `.svg`, `.css`, `.ts`, `.js` and `.mjs` file git tracks in `apps/*/nuxt`,
`libs/ts/vue/ui` and the theme's hand-written files (not the generated files or the logos), and checks
each declaration:

| Property | Takes tokens with the role |
|---|---|
| `color`, `caret-color`, `text-decoration`, `text-emphasis`, `-webkit-text-fill-color`, `-webkit-text-stroke` | `text` |
| `background`, `background-color` | `background` |
| `border` (and each side), `column-rule`, `fill`, `stroke` | `text`, `ui` or `decorative` |
| `outline` | `text` or `ui` (a focus ring must reach 3:1, which a decorative token doesn't promise) |
| `accent-color` | `ui` |
| `box-shadow` | `text`, `ui` or `decorative`, and `--theme-shadow-*` |

The longhands that hold a color (`border-top-color`, `outline-color`, …) follow their shorthand.
`text-shadow` and every other property ending in `color` take no token. A font, size, space, radius
or motion token fails in a property that holds only a color. So `color: var(--theme-accent)` fails:
the accent is decorative gold (2.37:1 on the light background), for rules and ornaments, never text.

These also fail:

- a hex code, `rgb()` and the other color functions, gradients, named colors, a color computed in
  code, and `background: currentColor`; the browser's system colors (`Canvas`, `CanvasText`, …) stay
  allowed until the apps are restyled in iteration 2.5 ([phase-2.md §9](../../../docs/plans/phase-2.md));
- a custom property of your own that holds a color or shadow token (`--btn-bg: var(--theme-primary)`):
  use the tokens directly;
- a custom property that isn't a theme token, used in a property that takes a color
  (`border: 1px solid var(--line)`); a `var()` fallback is checked too;
- a `--theme-` name that isn't a token of every theme (a misspelling), and declaring a `--theme-*` or
  `--chapelcore-*` property;
- `--chapelcore-*` outside `VersionBadge.vue`, and the `.cc-design-swatch-*` classes or `swatches.css`
  outside the `/design` page;
- `opacity` outside `@keyframes` and a disabled rule (`:disabled` or `[aria-disabled="true"]`), and
  `filter`, `backdrop-filter`, `mix-blend-mode`, `background-blend-mode` and the other `*-opacity`
  properties outside a disabled rule, because they change contrast where no check can see it. In a
  disabled rule a filter may use only functions that draw no color (`drop-shadow()` fails). A `style`
  attribute, a style set from code (`:style`, `el.style`, `setProperty()`) and the `opacity`, `filter`
  and `*-opacity` attributes on an element have no selector, so they fail too. The values that change
  nothing (`opacity: 1` and the other `*-opacity: 1`, `filter: none` and `backdrop-filter: none`,
  `mix-blend-mode: normal` and `background-blend-mode: normal`) pass in any CSS text, including a
  `style` attribute, but not when set as a JavaScript value or in an `opacity="1"` attribute.

## Changing or adding a theme

To approve a new pair, add the background to the token's `on` list in `tokens.json` and run
`pnpm theme:build`. To make a theme for another church, copy `libby/` to a new folder, change its
`tokens.json`, run `pnpm theme:build` and add the generated files to `exports` in `package.json`.
The build writes nothing until every theme passes, and lists every problem, such as each pair below
its minimum. Keep the same token names and roles: `pnpm check:colors` accepts a name only when every
theme declares it, and stops when a token has different roles in two themes.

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
