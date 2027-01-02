<!--
  README.md — what a church theme is and what its tokens.json holds.
  Why: tokens.json is edited by hand and can't carry comments, so its shape is written down here for
  anyone changing a color or adding a token.
  Connects to: docs/plans/phase-2.md §4 (Libby's palette, tokens and pairs), §6.1 (the theme
  package), §6.2 (the contrast gate and the color check), §6.4 (fonts) and §6.6 (the logo);
  libs/shared/fonts/SOURCES.md (the font files); libby/logo/NOTICE.md; PLAN.md D22 (plain CSS with semantic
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
| `css/base.css` | Element defaults for every theme: page colors and fonts, headings, underlined links, the focus ring, scroll padding and selected text |
| `css/components.css` | The `cc-` classes (containers, sections, buttons, badges, cards, scripture, form fields, the color-scheme switch), for [`@chapelcore/vue-ui`](../../ts/vue/ui/) and any other frontend. Put nothing focusable in a card's header band (`.cc-card__header`) and nothing clickable inside `.cc-scripture`: the focus ring isn't approved on the first, and link and focus colors aren't approved on the second |
| `libby/tokens.json` | Libby's theme as data. The only place its colors are written, apart from the logo files |
| `libby/tokens.css` | Generated: every semantic color and every other value as a `--theme-*` custom property (below) |
| `libby/pairs.json` | Generated: every approved pair with its role, minimum and light and dark contrast ratio |
| `libby/swatches.css` | Generated: one `.cc-design-swatch-<family>-<step>` class per palette color, for the `/design` page only |
| `libby/fonts.css` | The `@font-face` rules for Libby's three fonts (below) |
| `libby/logo/` | Libby's seal and mark as SVG, and `NOTICE.md`, which says who may use them (below) |
| `libby/logo/icons/` | The browser-tab and home-screen icons and `site.webmanifest` (below) |

The package exports the two stylesheets in `css/`, `tokens.json`, the three generated files, `fonts.css` and
everything in `logo/` (`@chapelcore/theme/libby/tokens.css`,
`@chapelcore/theme/libby/logo/libby-naz-seal-color.svg`, and so on).

## Fonts

`libby/fonts.css` declares Cinzel (h1, h2 and card titles), Lora (running text and scripture, roman and italic) and
DM Sans (h3 to h6, navigation, buttons and labels, roman and italic), under the family names in `tokens.json`'s
font stacks, with `font-display: swap`. It loads the files in
[`libs/shared/fonts/`](../fonts/SOURCES.md) by relative path, so the files aren't part of this package.
They are the projects' own files, unmodified (no subsetting, renaming or converting), each family with
its SIL Open Font License text, to be served from our own server, never from Google Fonts
([phase-2.md §6.4](../../../docs/plans/phase-2.md)). That folder also holds Atkinson Hyperlegible Next
for ChapelCore's version badge, which is not part of a church's theme.

## Logos and icons

The SVGs in `libby/logo/` are named `libby-naz-<form>-<color>.svg`:

| Form | What it is |
|---|---|
| `seal` | The full seal: the mountains and river in an open circle, with the Church of the Nazarene's logo in the gap. The main logo |
| `seal-plain` | The same circle, closed, without the denomination's logo: for small sizes (below about 96 px, where the Bible and cross can't be read) |
| `mark` | The mountains and river only, to sit beside the church's name, with the denomination's logo elsewhere on the same page |

Each comes in `color` and `gray` for light backgrounds, and `color-dark` and `white` for dark ones.
Don't recolor or alter them: the denomination's style guide allows its logo only in gray `#4A4B4C` or
white, unchanged. An `<img>` of the seal has an empty `alt` where the church's name is right beside it,
and `alt="Libby Church of the Nazarene"` elsewhere. The logos keep their own colors: `pnpm check:colors`
doesn't read `logo/`.

The icons in `libby/logo/icons/`:

| File | What it is |
|---|---|
| `favicon.svg`, `favicon.ico` (16, 32, 48 px) | Browser tab: the plain seal simplified so it reads at tab size. The SVG switches to the dark colors in dark mode |
| `apple-touch-icon.png` (180 px), `icon-192.png`, `icon-512.png` | Home screen: the full seal on stone-100 |
| `site.webmanifest` | The app's name and colors; it lists the 192 and 512 px icons |

The icons are generated outside the repository from the logo files and aren't edited by hand; to change
one, make it again and replace it in a reviewed PR. The PNG, ICO and manifest files can't carry a header
comment, so this table is their description.

With `CHAPELCORE_SITE_LOGO=libby`, the public site shows the two color seals on its coming-soon page and
all 12 SVGs on `/design`, and copies `icons/` into its build. The files are chosen when the site is built
(`apps/web/nuxt/app/church-logo/`), so a build without the setting holds none of the artwork.

The Church of the Nazarene's logo and name are its registered trademarks, and neither they nor the
artwork may be reused by others ([NOTICE.md](libby/logo/NOTICE.md)).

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

Four commands keep the theme, everything that uses it and the fonts honest; the `contrast` CI job runs
them in this order:

| Command | What it checks |
|---|---|
| `pnpm theme:build --check` | The generated files are current |
| `pnpm check:contrast` | Every approved pair meets its minimum in light and dark mode, for every theme and every brand kit |
| `pnpm check:colors` | No color outside the theme, and each token in a property that takes its role |
| `pnpm check:fonts` | Every file in `libs/shared/fonts/` matches its `SOURCES.md`, each family has its `OFL.txt`, every `@font-face` under `apps/` and `libs/` loads a listed font, and nothing there names Google Fonts' servers |

`pnpm test:scripts` (in the `test-js` job) also tests the two stylesheets in `css/`: each text color in
them sits on a background that `libby/tokens.json` approves for it (the token's `on` list), and
rules pages rely on, such as underlined links, the focus ring and the disabled look, are there. A new
rule that sets `color` or `background` is added to the list in `scripts/theme-css.test.mjs`, or the
test fails. It reads Libby's tokens only, not another theme's.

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
  code, `background: currentColor`, and the browser's system colors (`Canvas`, `CanvasText`, …), also
  inside `@media (forced-colors: active)`;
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

A change to Libby's theme or to the stylesheets in `css/` that shows on a page also needs new screenshots
([development.md §9.6](../../../docs/runbooks/development.md#96-changing-the-look-on-purpose)).

To approve a new pair, add the background to the token's `on` list in `tokens.json` and run
`pnpm theme:build`. To make a theme for another church, copy `libby/` to a new folder without its
`logo/` folder (that artwork and trademark aren't for reuse), change its `tokens.json` and `fonts.css`,
run `pnpm theme:build`, and add the generated files and `fonts.css` to `exports` in `package.json`. A
new font's files go in their own folder in `libs/shared/fonts/`, unmodified, with the license as
`OFL.txt`, and a row in `SOURCES.md` for every file, `OFL.txt` included, with a URL at a full commit or a
release.
The build writes nothing until every theme passes, and lists every problem, such as each pair below
its minimum. Keep the same token names and roles: `pnpm check:colors` accepts a name only when every
theme declares it, and stops when a token has different roles in two themes.

## What `tokens.json` holds

| Key | What it is |
|---|---|
| `prefix` | `theme`, the start of every CSS custom property name |
| `palette` | The raw colors: family → step → hex (`"forest": { "500": "#2d6a4f" }`), or family → hex for a single color (`"white": "#ffffff"`). Family names have no hyphen |
| `color` | The semantic color tokens (below) |
| `font` | Font stacks: `display` (h1, h2, card titles), `body` (running text, scripture), `ui` (h3 to h6, navigation, buttons, labels) |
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
