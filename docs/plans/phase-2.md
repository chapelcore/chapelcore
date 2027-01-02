# Phase 2 plan — Design system (theme restoration) → 0.2.0

> **Status: APPROVED** by the owner 2026-12-11, with the decisions in §16 (every recommendation
> except G12, where the alternative was chosen for now, and Q1, where no credit line is used).

This plan expands [PLAN.md → Phase 2](../../PLAN.md) the way
[phase-1.md](phase-1.md) expanded Phase 1. It owns the iterations, tests,
dependencies and risks of Phase 2; PLAN.md keeps the summary.

---

## 1. What you'll be able to see when Phase 2 is done

- **`https://libbynaz.org/admin`** (and test's) has the restored Kootenai look: a sidebar, a top
  bar with the ChapelCore version badge, and the status page built from the shared components,
  in light and dark mode. A switch in the top bar chooses System, Light or Dark.
- The admin's browser tab shows the **ChapelCore favicon** (graphite arch), with its dark-tab
  version.
- **`https://test.libbynaz.org`** shows the coming-soon page in Libby's theme, with the new
  **church seal**, Cinzel and Lora type and the church's favicon. Both apps show the church's name.
- **`https://test.libbynaz.org/design`** shows every color, font and component in light and dark
  mode: the reference for anyone changing the theme (test only until the Phase 4 cutover, G11).
- **A pull request that adds an unreadable color pair can't be merged:** the `contrast` job checks
  every approved text and background pair against WCAG AA, refuses any color written outside the
  theme, and the end-to-end tests run accessibility checks on the real pages.
- **A pull request that changes the look by accident fails** the visual comparison, with the
  before and after pictures to look at.

No church features yet. The old site at `libbynaz.org/` stays unchanged.

## 2. Scope

**In:** drift analysis and restored palette · `libs/shared/theme` (Libby's tokens, base and
component CSS, fonts, the church logo) · the contrast gate that replaces 1.7's `check:colors` ·
accessibility checks in the e2e suite · visual drift check · `libs/ts/vue/ui` components · the
admin shell (sidebar, top bar, version badge, color-scheme switch) · the project brand in the
admin (favicons, badge tokens, its font) · the web's coming-soon page and `/design` in Libby's
theme · release 0.2.0.

**Out:** sign-in screens, settings, a theme chosen per deployment in the admin (Phase 3 settings or
Phase 12) · a second church theme or a neutral default theme (Phase 12, portability) · Lighthouse
(Phase 4) · the "Powered by ChapelCore" footer link (D21: its own plan and a DOMAIN-MODEL setting)
· help articles (from Phase 3 on, CLAUDE.md step 12) · Source Serif 4 (G7: it waits, §6.4).

**Domain model and contract:** no change. Phase 2 adds no domain object, endpoint or schema;
`DOMAIN-MODEL.md` and `libs/shared/contract` are untouched.

---

## 3. Drift analysis

Sources compared: the **original** palette
(`churchos-v7-archive/packages/config/tailwind.config.ts`, 5 families × 11
steps) and the **archived** `packages/config/src/tokens.css` in tag `archive/fastapi-0.x` (the
FastAPI build's Tailwind v4 tokens). ΔE is the CIE76 color difference: under about 2 is hard to
see, over 5 is obvious side by side.

### 3.1 What changed

| Family | Steps kept | Steps dropped | Shifted (ΔE) | What it did to the look |
|---|---|---|---|---|
| **Forest** (primary) | 50–900 | 950 | 300 (3.2), 400 (1.2), others < 1 | Almost none; 500 and 600 identical |
| **Kootenai** (secondary) | 50–900 | 950 | **400 (4.4)** `#3a91a1` → `#4d9bac`, 300 (1.9), others ≤ 1.2 | A lighter, grayer mid-teal |
| **Gold** (accent) | 50–900 | 950 | **400 (11.7)** `#e8a812` → `#d9a330`; 300 (6.8), 200 (6.2), 600–900 (4.6–5.9), 50–100 (≈ 2.6) | **Every gold except 500 changed:** the warm stained-glass golds became duller, browner ones |
| **Charcoal** (dark surfaces) | 700, 800, 900 | **50–600 and 950** | **700 (4.4)** `#1e2d2f` → `#1a2426`; 800 (3.6) `#141f21` → `#101819` | The teal undertone mostly gone; the dark surface moved from 700 to 900 (near black) |
| **Stone** (light surfaces) | 50, 100, 200 | **300–950** | 100 (1.4) `#f4f1ec` → `#f0ede8`; 200 (2.6) `#e8e2d8` → `#e0dbd2` | Cooler, grayer; the background moved from 100 to 50 |

Also: the archive's `brand.*` aliases (primary forest-500, secondary kootenai-500, accent gold-500,
dark charcoal-700, light stone-100) were not carried over, so components named palette steps
directly (`text-charcoal-900`, `bg-forest-100`). There were no semantic tokens at all.

### 3.2 Consequences found in the archived build

| Problem | Where | Measured |
|---|---|---|
| No middle neutrals, so components borrowed Tailwind's own gray | `.form-input::placeholder` `#9ca3af` | **2.54:1** on white (fails 4.5) |
| Input border too faint to see the field | `.form-input` stone-200 on white | **1.38:1** (fails 3:1 for controls) |
| Dark-mode card edges invisible | `.co-card` dark: card charcoal-800, border charcoal-700 | 1.14:1 (decorative, so not a WCAG failure, but the card has no visible edge) |
| Teal used as text fails | kootenai-500 on the archive's page (its stone-50) and its stone-100 | **4.41 / 4.00:1** (fails 4.5; 4.15:1 on the original stone-100) |
| Gold used as text fails | gold-500 on the archive's page or white | **2.51 / 2.66:1** |
| Focus ring weak on white | forest-400 on white | 3.83:1 (passes 3:1, barely) |
| Card headers chosen per component, with raw palette steps | `CoCard` title `text-charcoal-900`, featured card's forest top border | No rule kept a header's text and background together (PLAN's "unreadable card headers") |

### 3.3 Conclusion

The drift was not a deliberate redesign: whole steps were dropped (no middle grays, no 950s), the
golds were re-derived by hand, and the dark surface and light background each moved one step.
Every contrast failure above comes from using palette steps directly, without a rule saying which
text may sit on which background.

**Decision (G1):** restore the **original palette exactly**, all five families at all 11 steps,
and let nothing but the theme's semantic tokens reach a component. The archived values are
dropped. One small addition: a red for errors (G2), which the original never had.

---

## 4. Palette and semantic tokens

The tables below are Libby's theme (`libs/shared/theme/libby/tokens.json`). Every number was
computed with the WCAG 2.x formula that the gate (§6.2) uses.

### 4.1 Palette

The original five families, unchanged (the step after the role is the original's "PRIMARY"):

| Family | 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Forest (primary; 500) | `#edf5f0` | `#d0e7d9` | `#a3cfb4` | `#6fb08a` | `#47916a` | `#2d6a4f` | `#23553f` | `#1a4030` | `#112b20` | `#081610` | `#030b08` |
| Kootenai (secondary; 500) | `#eaf4f6` | `#cce6eb` | `#9acdd7` | `#61afbc` | `#3a91a1` | `#3a7d8c` | `#2e6470` | `#234c55` | `#17333a` | `#0c1a1e` | `#060d10` |
| Gold (accent; 500) | `#fdf6e3` | `#faebbf` | `#f5d57a` | `#efbe3f` | `#e8a812` | `#c9962b` | `#a3780f` | `#7c5b0a` | `#553e07` | `#2e2103` | `#180f01` |
| Charcoal (dark surfaces; 700) | `#eef0f1` | `#d5dadc` | `#abb5b9` | `#7e9097` | `#566c73` | `#374d53` | `#2c3e44` | `#1e2d2f` | `#141f21` | `#0a1012` | `#050809` |
| Stone (light surfaces; 100) | `#faf8f5` | `#f4f1ec` | `#e8e2d8` | `#d5ccbf` | `#bfb4a3` | `#a39888` | `#857a6c` | `#665e52` | `#4a4239` | `#2e2820` | `#171310` |

Plus:

| Family | Steps | Values | Why |
|---|---|---|---|
| **Ember** (G2, new) | 50, 300, 600, 900 | `#fbeeec` `#e88e80` `#a63a2c` `#3d1f1b` | Error text and error notices (form fields from 2.4, the admin's error notice). A warm brick red in the same muted tone as the other families. Only four steps until something needs more |
| `white` | — | `#ffffff` | Text on the primary button in light mode |

### 4.2 Semantic tokens

Components use only these. `role` tells the gate what to check: **text** needs 4.5:1, **ui**
(control borders, focus ring) needs 3:1, **background** is checked through the tokens that sit on
it, **decorative** is never text and never the only sign of anything, so it has no minimum.

| Token | Light | Dark | Role | Use |
|---|---|---|---|---|
| `surface` | stone-100 `#f4f1ec` | charcoal-800 `#141f21` | background | Page background |
| `surface-raised` | stone-50 `#faf8f5` | charcoal-700 `#1e2d2f` | background | Cards, inputs, menus, sidebar |
| `text` | charcoal-700 `#1e2d2f` | stone-100 `#f4f1ec` | text | Body text and headings |
| `text-muted` | charcoal-400 `#566c73` | charcoal-200 `#abb5b9` | text | Captions, hints, timestamps |
| `link` | kootenai-600 `#2e6470` | kootenai-300 `#61afbc` | text | Links |
| `link-hover` | kootenai-700 `#234c55` | kootenai-200 `#9acdd7` | text | Links under the pointer |
| `primary` | forest-500 `#2d6a4f` | forest-300 `#6fb08a` | background | Primary button |
| `primary-hover` | forest-600 `#23553f` | forest-200 `#a3cfb4` | background | Primary button under the pointer |
| `on-primary` | white `#ffffff` | charcoal-900 `#0a1012` | text | Text on primary buttons |
| `secondary-text` | forest-500 `#2d6a4f` | forest-300 `#6fb08a` | text | Outlined button text and border |
| `card-header-bg` | forest-500 `#2d6a4f` | forest-700 `#1a4030` | background | Card header band |
| `card-header-text` | stone-50 `#faf8f5` | stone-100 `#f4f1ec` | text | Text in the card header band |
| `accent` | gold-500 `#c9962b` | gold-400 `#e8a812` | decorative | Stained-glass gold: rules and ornaments |
| `accent-text` | gold-700 `#7c5b0a` | gold-300 `#efbe3f` | text | Gold text (a scripture reference) |
| `scripture-bg` | gold-50 `#fdf6e3` | charcoal-700 `#1e2d2f` | background | Scripture callout |
| `border` | stone-300 `#d5ccbf` | charcoal-600 `#2c3e44` | decorative | Card and divider lines |
| `border-control` | charcoal-400 `#566c73` | charcoal-300 `#7e9097` | ui | Borders of inputs and outlined buttons |
| `focus` | kootenai-600 `#2e6470` | kootenai-300 `#61afbc` | ui | Focus ring, drawn 2 px outside the element, so it sits on the surface |
| `danger` | ember-600 `#a63a2c` | ember-300 `#e88e80` | text | Error text, error borders and the danger badge's words |
| `danger-bg` | ember-50 `#fbeeec` | ember-900 `#3d1f1b` | background | Error notice and the danger badge |
| `badge-forest-bg` / `-text` | forest-100 / forest-700 | forest-900 / forest-200 | background / text | Green badge |
| `badge-teal-bg` / `-text` | kootenai-100 / kootenai-700 | kootenai-900 / kootenai-200 | background / text | Teal badge |
| `badge-gold-bg` / `-text` | gold-100 / gold-800 | gold-900 / gold-200 | background / text | Gold badge |

**Choices behind these values:**
- **Light page stone-100, cards stone-50** (the original "PRIMARY background" is stone-100). Cards
  are only a little lighter than the page, so they carry a `border` line and a soft shadow. The
  archive used pure white cards; white is the alternative if stone-50 looks too flat (G3).
- **Dark page charcoal-800, cards charcoal-700** (the original "PRIMARY dark surface" is
  charcoal-700, kept for everything raised). The archive used charcoal-900, which is near black.
- **Links are teal-600, not teal-500**: 500 fails on the light page (4.15:1).
- **In dark mode, buttons turn light green with dark text** (forest-300 / charcoal-900, 7.53:1);
  forest-500 with white text would sit almost invisibly on the dark page.
- **Gold is never text in light mode except gold-700.** Gold-500 stays the scripture rule and the
  ornaments.

### 4.3 Every approved pair

The gate checks exactly these (each foreground's `on` list in `tokens.json`), in both modes:

| Pair | Needs | Light | Dark |
|---|---|---|---|
| `text` on `surface` · `surface-raised` · `scripture-bg` | 4.5 | 12.67 · 13.46 · 13.23 | 14.94 · 12.67 · 12.67 |
| `text-muted` on `surface` · `surface-raised` | 4.5 | 4.92 · 5.23 | 8.05 · 6.82 |
| `link` on `surface` · `surface-raised` | 4.5 | 5.87 · 6.24 | 6.71 · 5.69 |
| `link-hover` on `surface` · `surface-raised` | 4.5 | 8.33 · 8.86 | 9.69 · 8.21 |
| `on-primary` on `primary` · `primary-hover` | 4.5 | 6.39 · 8.60 | 7.53 · 11.08 |
| `secondary-text` on `surface` · `surface-raised` | 4.5 | 5.67 · 6.03 | 6.61 · 5.61 |
| `card-header-text` on `card-header-bg` | 4.5 | 6.03 | 10.24 |
| `accent-text` on `surface` · `surface-raised` · `scripture-bg` | 4.5 | 5.55 · 5.90 · 5.80 | 9.70 · 8.23 · 8.23 |
| `border-control` on `surface` · `surface-raised` | 3 | 4.92 · 5.23 | 5.07 · 4.30 |
| `focus` on `surface` · `surface-raised` | 3 | 5.87 · 6.24 | 6.71 · 5.69 |
| `danger` on `surface` · `surface-raised` · `danger-bg` | 4.5 | 5.71 · 6.07 · 5.68 | 6.90 · 5.85 · 6.11 |
| badge text on its badge (forest · teal · gold) | 4.5 | 8.85 · 7.19 · 8.52 | 10.72 · 10.23 · 11.00 |

The lowest is `text-muted` on the light page, 4.92:1. The focus ring is drawn outside the
element, so its neighbor is the surface, not the button (on the primary button itself it would be
1.04:1); for the same reason nothing focusable goes inside the card header band (§6.3).

**Links in running text are underlined.** Link and body text differ by only 2.16:1 (light) and
2.23:1 (dark), so color alone can't mark a link (WCAG 1.4.1); navigation links that stand alone
may drop the underline.

**More tokens the components need** (added in 2.2 with their pairs, so no component improvises):
`topbar-bg` (= `surface-raised`), `nav-current-text` and `nav-current-marker` (current sidebar
item: `text` with a gold bar drawn as its start border; the bar shows which item is current, so it
is a `ui` token, gold-600 / gold-400, 3.77 / 6.82 on `surface-raised`, where `accent` would be
2.51:1), `ghost-hover-bg` (= `surface`), `placeholder` (= `text-muted`, held to 4.5:1 on
`surface-raised`), `selection-bg` / `selection-text` (kootenai-200 with `text` in light mode, 8.21;
kootenai-700 with `text` in dark mode, 8.33). The gate checks these tokens' pairs too, and
`text` on `danger-bg` (the error notice's body text). Disabled controls are exempt from contrast
(WCAG 1.4.3); `opacity` is allowed in them and in `@keyframes` (§6.2).

### 4.4 Other tokens (carried over from the original)

- **Fonts:** `--theme-font-display` Cinzel (h1, h2, card titles), `--theme-font-body` Lora (body, scripture),
  `--theme-font-ui` DM Sans (h3 to h6, navigation, buttons, labels, the admin's text), each with the
  original fallbacks (Georgia, system-ui). JetBrains Mono is dropped: nothing shows code yet.
- **Type scale, spacing, radius, shadows:** the original's values, as `--theme-text-*`,
  `--theme-space-*`, `--theme-radius-*`, `--theme-shadow-*`. Shadows are the only tokens allowed
  a transparent color (the original's charcoal-700 at 6–16 %); they never carry text.
- **Motion:** the original fade-in and fade-up only, and none under `prefers-reduced-motion`.

---

## 5. The repository after Phase 2

```
libs/shared/theme/                         @chapelcore/theme (CSS and data only, no build tool)
├── package.json                           exports the CSS, tokens.json, pairs.json and the logo files; no dependencies
├── README.md                              what a theme is, the token rules, how a church rebrands
├── css/
│   ├── base.css                           element defaults (body, headings, links, focus) from semantic tokens
│   └── components.css                     .cc-button, .cc-card, .cc-badge, .cc-field, .cc-scripture, .cc-container, .cc-section, .cc-scheme-switch
└── libby/
    ├── tokens.json                        THE SOURCE: palette, semantic tokens (light, dark, role, on, use), fonts, scale
    ├── tokens.css                         generated: semantic tokens only, no palette variables
    ├── pairs.json                         generated: every approved pair with its ratio (for /design)
    ├── swatches.css                       generated: one class per palette color (for /design only)
    ├── fonts.css                          @font-face for Cinzel, Lora, DM Sans
    └── logo/                              the seal and mark SVGs, NOTICE.md (Nazarene trademark, artwork terms), icons/ (tab and home-screen)
libs/shared/fonts/                         upstream font files, unmodified, one folder per family with its OFL.txt; SOURCES.md with checksums (G8)
libs/ts/vue/ui/                            @chapelcore/vue-ui: .vue and .ts source, no build; Vitest + jsdom tests
├── src/components/                        CcButton, CcCard, CcBadge, CcField, CcScripture, CcContainer, CcSection, CcSchemeSwitch
├── src/composables/useColorScheme.ts      System / Light / Dark preference (G9)
└── test/
apps/admin/nuxt/app/                       app.vue → <NuxtLayout><NuxtPage/>; layouts/default.vue (the shell); pages/index.vue (status); components/VersionBadge.vue
apps/web/nuxt/app/                         app.vue → <NuxtPage/>; pages/index.vue (coming soon, themed); pages/design.vue
scripts/
├── lib/contrast.mjs                       contrastRatio() and the pair rules, used by the two scripts below
├── build-theme.mjs                        tokens.json → tokens.css, pairs.json + swatches.css (and --check: fails when stale)
├── check-contrast.mjs                     the token-pair gate (new)
├── check-colors.mjs                       rewritten: role-aware, only semantic tokens outside the theme
└── check-fonts.mjs                        every font file matches SOURCES.md
e2e/tests/
├── accessibility.spec.ts                  axe + keyboard and focus assertions, both browsers, light and dark
└── visual.spec.ts (+ -snapshots/)         screenshot comparisons, Chromium, baselines made in CI
.github/workflows/visual-baselines.yml     manual run that makes new baselines and uploads them
docs/libby-logo-v3.svg, docs/inkscape-logo-instructions.md   removed (2.3, when the seal arrives)
```

---

## 6. What gets built

### 6.1 `libs/shared/theme`

- **`tokens.json` is the only place a color value is written.** Its shape:
  `palette` (family → step → hex), `color` (token → `light`, `dark` as palette references,
  `role`, `on`, `use`), `font`, `text`, `space`, `radius`, `shadow`, `motion`.
- **`scripts/build-theme.mjs`** writes `tokens.css`: `:root { --theme-surface: #f4f1ec; … }`, the
  dark values under `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }` and
  `:root[data-theme="dark"]`, the same switch the brand kits use, so the badge and the theme
  always agree. Each `data-theme` rule also sets `color-scheme: light` or `dark`, so native
  inputs, selects and scroll bars follow the switch, not the operating system. **Palette steps are
  not emitted as variables**, so a component can't reach `forest-500` even by mistake (G5). It also
  writes `pairs.json` (each approved pair and its ratio), which `/design` displays, so the ratio is
  computed in one place. It writes `swatches.css` too (one class per palette color, for `/design`
  only). The generated files are committed; `--check` fails when they're stale.
- **`base.css`** and **`components.css`** use only `var(--theme-*)`. They are plain CSS, so a
  later Blade or other frontend can use the same classes (PLAN: "component CSS, any frontend").
  Class prefix `cc-`. `base.css` underlines every link (a class may drop it, as buttons do) and sets `scroll-padding-top`
  to the top bar's height, so a focused element is never hidden under it (WCAG 2.4.11).
- **Theme choice:** the apps import `@chapelcore/theme/libby/tokens.css` (and its `fonts.css`)
  directly. Choosing a theme per deployment is out of scope (§2); the folder layout lets another
  theme sit beside `libby/` later.
- **README:** the token rules, the roles, how to add a pair, and how a church rebrands (copy
  `libby/`, change `tokens.json`, run the build, the gate tells you what fails).

### 6.2 The contrast gate (replaces 1.7's color check)

The CI job keeps its name, **`contrast`**, so the rulesets don't change. It still needs no
install (Node's built-in modules and git). Four steps:

1. **Generated files are current:** `build-theme.mjs --check`.
2. **Every pair passes** (`check-contrast.mjs`): for each theme and for the brand kits, every
   foreground token against every background in its `on` list, in light and dark, with the WCAG
   2.x relative-luminance formula: text 4.5:1, ui 3:1. It also fails when a token has no role,
   a `text` or `ui` token has an empty `on` list, an `on` entry isn't a `background` token, a
   value isn't an opaque palette reference, or a decorative token appears in an `on` list. The
   brand kits' `tokens.json` have no `on` lists; the gate checks a fixed list for them (`text`,
   `text-muted` and `link` on `surface` and `surface-raised`, `on-primary` on `brand-primary`,
   `focus` and `border` on both surfaces).
3. **No color outside the theme, and each token in its kind of property** (`check-colors.mjs`,
   rewritten; G6). It checks every `.vue`, `.html`, `.svg`, `.css`, `.ts`, `.js` and `.mjs` file
   git tracks in `apps/*/nuxt`, `libs/ts/vue/ui` and `libs/shared/theme`, except each theme's
   generated `tokens.css` and `swatches.css` and its `logo/` folder. Color values live in
   `tokens.json`, the generated files, the brand kits and the logos (exempt from contrast
   minimums, WCAG 1.4.3); in the checked files no color value may be written. A token's role
   comes from `tokens.json`'s `color` group and its name from the generated `tokens.css`. A token
   with different roles in two themes stops the check; a name that not every theme declares isn't
   a token, so using it fails. The rules (a `var()` fallback
   is checked too):
   - **Which tokens a property takes** (a shorthand and its color longhands, so
     `text-decoration-thickness` takes none). `color`, `caret-color`, `text-decoration`,
     `text-emphasis`, `-webkit-text-fill-color` and `-webkit-text-stroke` take **text** tokens.
     `background` and `background-color` take **background** tokens. `border` (and each side),
     `column-rule`, `fill` and `stroke` take **text, ui or decorative** tokens; `outline` takes
     **text or ui** tokens (a focus ring must reach 3:1, which a decorative token doesn't
     promise); `accent-color` takes **ui** tokens; `box-shadow` takes **text, ui or decorative**
     tokens and `--theme-shadow-*` tokens. `text-shadow` and every other property ending in
     `color` take no token. So `color: var(--theme-accent)` (gold, 2.37:1) fails even though it
     is a token.
   - **Other tokens.** A font, size, space, radius or motion token fails in a property that holds
     only a color (`color`, `border-color`, `fill`, …) and passes elsewhere, so
     `box-shadow: 0 0 0 var(--theme-space-0-5) var(--theme-focus)` is fine. A custom property
     that isn't a theme token fails in a property that takes a color, and no color or shadow
     token may sit in any other property, a custom property included: components use tokens
     directly, never through a local `--btn-bg`. A `--theme-` name that not every theme declares
     fails in any property, which catches misspellings.
   - **Declaring and brand tokens.** Declaring a `--theme-*` or `--chapelcore-*` property in a
     checked file fails. `--chapelcore-*` names are allowed only in `VersionBadge.vue`, and
     `cc-design-swatch-` classes and `swatches.css` only in `apps/web/nuxt/app/pages/design.vue`.
   - **No raw colors.** Hex, `rgb()` and the other color functions, gradients, named colors and
     colors computed in code fail, and so does `background: currentColor` (a text color behind
     content has no approved pair). The browser's system colors (`Canvas`, `CanvasText`, …) fail
     too, also inside `@media (forced-colors: active)`.
   - **Opacity, filters and blending** change contrast where no check can see it. `opacity` is
     allowed in `@keyframes` and in disabled rules; `fill-opacity`, `stroke-opacity`,
     `stop-opacity`, `flood-opacity`, `filter`, `backdrop-filter`, `mix-blend-mode` and
     `background-blend-mode` only in disabled rules, and a filter there may use only functions
     that draw no color (`drop-shadow()` fails). A disabled rule is one where every selector in
     its list names `:disabled` or `[aria-disabled="true"]` (not inside `:not()`; a list inside
     `:is()`, `:where()` or `:has()` must name it in every part); a rule nested in a disabled
     rule counts, and so does `.field:has(:disabled)`. A `style` attribute and a style set from code (`:style`,
     `el.style`, `setProperty()`, a `style:` key) have no selector, so they fail, and so do the
     `opacity`, `filter` and `*-opacity` attributes on an element (a component's prop of that
     name passes). Fades are therefore written as `@keyframes`. The values that change nothing
     (`opacity` and the other `*-opacity` properties set to `1`, `filter` and `backdrop-filter` set to
     `none`, `mix-blend-mode` and `background-blend-mode` set to `normal`) pass in any CSS text, so a
     reset such as `::placeholder { opacity: 1 }` is fine. Any other value fails, including `0.99`,
     `1.0`, `var(--x)` and `none blur(2px)`. A neutral value set as a JavaScript value or an
     `opacity="1"` attribute still fails.
   The existing tests carry over.
4. **Fonts match their sources** (`check-fonts.mjs`, §6.4).

The math (`scripts/lib/contrast.mjs`) is small and fully specified by WCAG, so no package is added
(§10). Its tests use known values: black on white 21:1, equal colors 1:1, `#767676` on white
4.54:1, and the archive's failing pairs from §3.2.

**What the gate can't see:** a component that puts a text token on a background it wasn't
approved for. For the two shared stylesheets, `scripts/theme-css.test.mjs` (in `test:scripts`)
checks this against Libby's `on` lists. For the rendered pages, the e2e accessibility checks (§6.7)
cover it: axe computes the contrast of the real, rendered text in both modes, and its "can't tell" results for color contrast fail too
unless the test names them with a reason.

It also can't see a decorative token used as an input's border (the property can't tell a card
from an input), colors behind computed keys (`{ [key]: 'red' }`), CSS escapes, images and the
browser frame's `theme-color`, files the check doesn't read (`.scss`, `.tsx`, `.cjs`), a
`@keyframes` animation that ends dimmed and stays there
(`animation-fill-mode: forwards`), or a style object built apart from the element
(`const styles = computed(() => ({ opacity: … }))` used as `:style="styles"`). Review and the
visual checks (§6.7) cover those.

### 6.3 `libs/ts/vue/ui` (`@chapelcore/vue-ui`)

Vue 3 components with `<script setup lang="ts">`, no Nuxt imports (the folder rule), shipped as
`.vue` and `.ts` source: the Nuxt apps compile them (`build.transpile`), so there is no library
build step (G15). Components are imported explicitly, never auto-imported. Each applies the theme's
`cc-` classes; none has a `<style>` color of its own.

| Component | Props and behavior | Tests (Vitest, jsdom) |
|---|---|---|
| `CcButton` | `variant`: primary, secondary, ghost; `type` default `button`; renders `<a>` when given `href`; `disabled` | Role and name; default type; disabled is not clickable; link form |
| `CcCard` | optional `title` (a string, so nothing focusable goes in the header band), `as` heading level (default h2); `featured` (a gold top rule and a deeper shadow) | Header only when titled; heading level; slot content |
| `CcBadge` | `tone`: forest, teal, gold, danger; text only (never color alone) | Class per tone; text rendered |
| `CcField` | label, `type` (text, email, textarea, select), hint, `error`, `v-model`; a select's `options` (`value`, `label`); `required` (also written beside the label) and `disabled`; ids from `useId()` wired with `aria-describedby`, `aria-invalid` when in error; the error starts with "Error:" and is announced politely when it appears; `class`, `style` and `hidden` stay on the wrapper, other attributes reach the control, except `id`, `aria-describedby` and `aria-invalid`, which the field sets | Label is associated; hint and error are described; invalid state; the same ids prerendered and in the browser |
| `CcScripture` | `quote` (Lora italic) and `reference` (`accent-text`) strings, `<figure>` + `<blockquote>` + `<figcaption>`; no slot, so nothing clickable goes inside (link and focus colors aren't approved on `scripture-bg`) | Structure and reference |
| `CcContainer`, `CcSection` | width and vertical rhythm from the original; `as` element | Element and class |
| `CcSchemeSwitch` | three radio buttons, System / Light / Dark, in a `<fieldset>` with a legend | Keyboard and checked state follow `useColorScheme()` |

`useColorScheme()` keeps the choice in `localStorage` under `chapelcore-color-scheme` (`system`,
`light` or `dark`: a display preference, not a credential or personal data) and sets `data-theme`
on `<html>`; `system` removes the attribute. Rendering touches no `window`, so a
prerendered page (`/design`) renders "System" first and hydrates without a mismatch. Every use on
a page shares one choice, read from storage when the first component mounts (or a choice is
made) and updated when another tab changes it. Any other stored value counts as `system` and is
left there; where storage is blocked or full, the choice lasts until the page closes. It never asks
`matchMedia`: without `data-theme`, the CSS follows the system itself. On test the
admin and the site share one origin, and in production the admin shares the old site's: the key's
`chapelcore-` prefix keeps it apart from the old site's storage, and both of our apps honor it,
which is intended (one choice for the church's own screens).

For the first public form (from Phase 3): on a prerendered page, an email address typed or a choice
made in a `CcField` before the page's script runs is replaced by the model's value, and the form has
to move focus to the first field in error (both are in the component's header).

### 6.4 Fonts (G7, G8)

| Font | Used by | Upstream files | Size (upstream WOFF2 unless noted) | License, Reserved Font Name |
|---|---|---|---|---|
| Cinzel (variable, wght) | Libby: display | `NDISCOVER/Cinzel`, pinned commit | 125 KB **TTF** (no WOFF2 published) | OFL 1.1, RFN "Cinzel Decorative" (a separate font, not used) |
| Lora (variable, roman + italic) | Libby: body, scripture | `cyrealtype/Lora-Cyrillic` v3.021 | 84 + 92 KB | OFL 1.1, RFN **"Lora"** |
| DM Sans (variable opsz+wght, roman + italic) | Libby: UI and the admin | `googlefonts/dm-fonts` (archived), pinned commit | 92 + 115 KB | OFL 1.1, none |
| Atkinson Hyperlegible Next (variable, roman) | Brand: the version badge | `googlefonts/atkinson-hyperlegible-next` (archived), pinned commit | 48 KB | OFL 1.1, none in that repository's OFL.txt (a copy elsewhere lists "ATKINSON" and "HYPERLEGIBLE"; treated as reserved to be safe) |
| Source Serif 4 | Brand: name and headings on ChapelCore's own screens | `adobe-fonts/source-serif` 4.005 | — (waits, see below) | OFL 1.1, RFN **"Source"** |

Totals: the site loads up to about 510 KB the first time (Cinzel, Lora, DM Sans, each only when a
page uses it), then from the browser's cache; the admin about 140–255 KB (DM Sans, Atkinson). The
release archive grows by about 1 MB (both apps carry their fonts).

**Decision: self-host, Google Fonts not used (G7).**
- **Privacy:** Google Fonts gives every visitor's IP address to Google; self-hosted, the site
  makes no third-party request (and needs none in a future Content Security Policy).
- **Pinning (CLAUDE.md step 9):** Google's CSS and files change without notice; committed files
  can't change by themselves.
- **Tests:** the visual drift check needs the same font every run, with no network.
- **Performance:** same origin, no extra DNS and TLS handshake. The cost is the full upstream
  files (above), larger than Google's per-language subsets.

**How:** we commit the **upstream files unmodified**: WOFF2 where the project publishes them,
Cinzel's TTF as published. Each family's folder has its `OFL.txt`, and `SOURCES.md` lists the
URL, commit or release, and SHA-256 of every file, which `check-fonts.mjs` verifies. **No
subsetting, renaming or converting**, so the Reserved Font Names (Lora, Source, possibly Atkinson)
are never an issue: the OFL treats a subset as a Modified Version that may not carry a reserved
name, and an unmodified file is not one. No conversion tool is needed. Fontsource's npm packages
were considered: pinned and updated by Dependabot, but they ship subsets, which runs into the
reserved names, and add five dependencies.

**Source Serif 4 waits (G7):** in Phase 2 no screen sets text in it (the logo's name is drawn as
outlines). It comes with the first screen that needs it (the installer or a docs site), as
Adobe's own WOFF2 files.

Loading: `font-display: swap`; no preloading in Phase 2 (Vite gives the files hashed names; Phase
4's Lighthouse work decides whether a preload is worth it).

### 6.5 The apps

**Site name and logo (both apps; G16):** both builds get the church's name and the logo setting:
- `build-release.mjs` passes `CHAPELCORE_SITE_NAME` to the admin build too, and `deploy.yml` sets
  "Libby Church of the Nazarene" for test and production.
- A new build setting, **`CHAPELCORE_SITE_LOGO`** (`libby` or empty, default empty), shows the
  church's logo. `deploy.yml` sets `libby` beside the name. Without it (CI's default build, any
  other church) no logo appears, so the Nazarene logo is never shown next to another name, and
  never by default. The e2e stack builds one site with both settings to test the logo.
- The release build and the site's build stop on any other value of `CHAPELCORE_SITE_LOGO`,
  and on `libby` with a site name other than "Libby Church of the Nazarene". The admin's own
  build doesn't read the setting.
- turbo.json lists the new setting in the `build` task's `env`; the apps' `.env.example` gain it.

**Admin (`apps/admin/nuxt`):**
- **Structure:** `app.vue` becomes `<NuxtLayout><NuxtPage/></NuxtLayout>`; the status page moves to
  `pages/index.vue`, unchanged in behavior.
- **Shell** (`layouts/default.vue`): a skip link (the first Tab stop); a sidebar (`<nav
  aria-label="Admin">`) with one entry, Status, collapsing behind a menu button on narrow screens
  (`aria-expanded`, `aria-controls`); a top bar with the church's name, the version badge and the
  scheme switch; `<main>` holds the page. The switch with its legend is about 60px high, so the
  bar hides the legend from sight (screen readers still read it). It stays on screen from 48rem
  up, where the admin raises `base.css`'s `scroll-padding-top` so that a church name of two lines
  still hides nothing; on a narrower screen the bar wraps and scrolls away with the page.
- **Version badge** (`VersionBadge.vue`): a pill with its own brand background
  (`--chapelcore-surface`, border, `text-muted`), so its text is checked against the brand's
  surface, not Libby's top bar. The graphite symbol (light and dark files, `alt=""` beside the
  words) and "ChapelCore 0.2.0" in Atkinson Hyperlegible Next. The version comes from
  `version.json`, as now. It is the only place the admin uses brand colors (G10). Atkinson's
  `@font-face` is declared in `VersionBadge.vue`, loading the file in `libs/shared/fonts/` (decided
  2026-12-26). Below 64rem the badge shows the symbol and the number, so the bar stays low: the name
  is hidden from sight and screen readers still read it. In forced colors the pill keeps the
  brand's colors.
- **The status page** keeps every behavior and every text of 1.7 (the e2e tests prove it); only
  its look changes: a `CcCard` per section, `CcBadge`-style status words (still with ✓ / ! / ✕
  and never color alone), `CcButton` for "Check again" and "Test error reporting", and the error
  notice on `danger-bg`. "Check again" sits in the status card, above the versions.
- **No flash of the wrong scheme:** the admin is a single-page app whose CSS paints before any
  plugin runs, so a three-line inline script in `<head>` reads the stored choice and sets
  `data-theme` first. It repeats `useColorScheme()`'s rule: the same key, only `light` or `dark`,
  read inside `try`. (A future Content Security Policy lists its hash.)
- **Favicons:** graphite's `favicon.svg` (dark-tab aware), `favicon.ico`, the PNGs,
  `apple-touch-icon.png` and `site.webmanifest`, copied by Nitro from
  `libs/shared/brand/graphite/icons/` into the build root (`publicAssets` with `baseURL: '/'`;
  the build root is what is served at `/admin/`), real files, not links (`deploy:check` refuses
  links). The `<link>` tags use the `/admin/` base. Proved in 2.5 checkpoint 3.
- **Look:** Libby's theme (G10): the admin belongs to the church; ChapelCore marks only the badge
  and the favicon.

**Web (`apps/web/nuxt`):**
- **Structure:** `app.vue` becomes `<NuxtPage/>`; `pages/index.vue` and `pages/design.vue`;
  `prerender.routes` lists `/design` (nothing links to it),
  and `deploy:check` requires `design/index.html` in a release that has the site.
- **Coming-soon page:** with `CHAPELCORE_SITE_LOGO=libby`, the church seal; the site name in
  Cinzel, "New website coming soon." in Lora, the version in the footer. Still readable with no
  JavaScript (1.8's test). The seal's `alt` is empty, since the name is right beside it. On a
  page, the full seal is never shown smaller than 96 px (below that the Bible and cross can't be
  read; the plain seal is used there), with clear space around the whole seal. The home-screen
  icons are the exception, and §6.6 gives the space inside the seal. The logo files are chosen when
  the site is built (`#church-logo` and `#church-logo-variants` in `nuxt.config.ts`), so a build
  without the setting holds none of them; `web-build.spec.ts` reads both builds to check it. The
  seal is at most 256 px wide.
- **Light and dark logos follow the switch, not only the system:** two `<img>` elements, shown and
  hidden by the same selectors as the tokens (`prefers-color-scheme` and `data-theme`), never a
  `<picture media>`, which can't see `data-theme`. So the white Nazarene logo never shows on a
  light page. An e2e test checks which one is visible in each combination.
- **`/design`:** the palette as swatches (the generated swatch stylesheet, §6.2), every semantic
  token with its pairs and ratios (from `pairs.json`), the fonts, every component in every variant,
  the scheme switch, and each logo variant on a fixed panel of its own background (gray and color
  on light, white and color-dark on dark), independent of the switch. The logo panels appear only
  in a build with `CHAPELCORE_SITE_LOGO=libby`, and the page heading then names the church, so the
  Nazarene logo never appears beside another name. `noindex`.
- **Favicons:** made from the seal (§6.6), and like the seal they come only with
  `CHAPELCORE_SITE_LOGO=libby`; without it the site has no favicon of its own.
- **Production:** the web is still not deployed to production (1.9 `deploy_web=false`), so
  `/design` exists on test only (G11); production gets the site with the Phase 4 cutover.

**Files in a build (2.5):**
- `libs/shared/fonts/` isn't a package, so Turborepo doesn't hash it: unless the `build` task lists it
  in `inputs`, a cached build keeps the old fonts. The site's build is never restored from the cache
  (`apps/web/nuxt/turbo.json`): a restore leaves the files of an earlier build in `.output/`, such as
  a logo build's artwork.
- A build copies only the font files a stylesheet names, so each app's build also copies every
  family's `OFL.txt` to `licenses/fonts/<family>/`.
- From `libs/shared/theme/libby/logo/`, the icons are copied from `icons/` only. `apple-touch-icon.png`
  gets its own `<link>`, and no icon is declared `maskable` in the manifest.

**Carried over from 2.4, for 2.5** (the head script's rule and the switch's height are under
"Admin" above):
- `data-theme` stays on `<html>` after client-side navigation away from `/design`, although public
  pages are meant to follow the system only. It is kept: every link on the site loads its page
  afresh, so the choice reaches no other page. Phase 4's navigation has to decide again.
- The radios of `CcSchemeSwitch` have `autocomplete="off"`, because without it Chromium, after Back,
  put an old choice over the stored one in a built app (the dev server didn't show it). The e2e tests
  cover Back in Chromium, and axe passes with that attribute on a radio.
- Not verified: a page restored from the back/forward cache might show an old scheme.
- A featured card's header band and top border follow the card's rounded corners. When two cards
  are forced side by side at 320 px, a button with a long word (such as "Registration") still sticks
  out of its card: it is left so, since the fix would split words in buttons, and `/design` stacks
  its cards at that width.

**Both:** `color-scheme: light dark` in the head; the stored choice applied before the first paint
in the admin; the prerendered public pages follow the system only, and `/design`'s switch applies
after load.

### 6.6 The Libby church logo

- The SVGs from `docs/proposals/branding/libby-church/` move to `libs/shared/theme/libby/logo/`
  **unchanged** (they already use the restored palette: forest-600, kootenai-600, and the 300s on
  dark). PNG versions of the logos stay out: the web uses the SVGs.
- **All 12 files are committed in 2.3 (G12, chosen for now):** the style guide lets a local
  Nazarene church use the denomination's logo and name. Placing Logo 4 in the ring's gap is the
  judgment call you accepted on 2026-11-23 (handoff). The coming-soon page shows the full seal.
- **If the seal is ever questioned,** the fully compliant fallback from the handoff applies: the
  `mark` files beside the church name, with the official logo placed separately and unchanged, the
  seal files removed and the home-screen icons remade from the plain seal, in a `fix/` PR (the old
  files would stay in the public repository's git history).
- **`NOTICE.md`** in that folder: the Church of the Nazarene logo inside the seal, and the name,
  are registered trademarks of the Church of the Nazarene, Inc.; Libby Church of the Nazarene uses
  them as a local church, under the permission the style guide gives local churches. The seal and
  mark artwork (mountains, the river's waves, the open-circle layout) is used for Libby's theme
  only. Neither is covered by any license of the repository, and neither may be reused by others.
  No credit line (Q1). The artist who drew the waves and the friend whose layout
  was used both agreed to its use in Libby's logo (§16).
- **Icons** (chosen 2026-12-28): the tab icons, `favicon.svg` (color, with the dark version under
  `prefers-color-scheme`) and `favicon.ico` (16, 32, 48), are the plain seal simplified so it reads
  at tab size: a heavier ring and waves, and the mountains filled solid. The `.ico` has a light disc
  inside the ring. The home-screen icons, `apple-touch-icon.png`, `icon-192.png` and `icon-512.png`,
  are the full seal with the official logo, the SVG unaltered, on Libby's stone-100, with a margin
  so a circle crop keeps the logo clear. `site.webmanifest` names the 192 and 512 icons;
  `apple-touch-icon.png` needs its own `<link>`. All six are in `logo/icons/`. Made outside the
  repository the way the brand kits are: the PNGs rendered with the already approved Playwright
  Chromium, the ICO packed by a few lines of Python's standard library, by extending
  `source/final.py`. Copied in a reviewed commit; the theme README says they are generated.
- **Clear space:** in the full seal the ring and the river are about 40 units from the official
  logo, half the style guide's minimum (the height of the "N" in "Nazarene", about 80 units here).
  The owner keeps the seal as approved (2026-12-28).
- **Minimum size:** the style guide asks for the logo to be at least 20 px wide. In the home-screen
  icons it is about a fifth of the width, so it is narrower than that when an icon is drawn smaller
  than about 94 px.
- `docs/libby-logo-v3.svg` and `docs/inkscape-logo-instructions.md` are removed in 2.3, in the
  same PR that adds the new files.

### 6.7 End-to-end: accessibility and visual drift

**Accessibility (`accessibility.spec.ts`):** `@axe-core/playwright` runs axe on the admin (status
OK, the database-down API, the API unreachable, the error notice shown), the coming-soon page and
`/design`, in Chromium and Firefox, with the color scheme emulated light and dark, with the switch set the other way
round (so the `data-theme` overrides are covered), and with `reducedMotion: 'reduce'` so no fade
is caught halfway. Tags: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, plus the
`best-practice` rules for landmarks and regions. **Zero violations**, and axe's `incomplete`
color-contrast results fail too; an exception needs a written reason in the test and your
approval. There is one: axe can't judge the ✓ and ✕ status marks in any color, so the test checks
instead that each mark has the color of its words.

axe doesn't test focus indicators or obscured focus, so explicit assertions do:
- Tab reaches the skip link first; the skip link moves focus to `<main>`.
- On every focusable element of the shell and `/design`, the computed `outline` is solid, at least
  2 px, offset 2 px, in the `focus` token's color, in both modes (WCAG 2.4.7, 1.4.11).
- With the top bar on screen, a focused element isn't hidden under it (2.4.11).
- The menu button's `aria-expanded` follows the sidebar; the `<nav>` landmark has its label.
- The right logo file is visible in each scheme and override combination.

**Visual drift (`visual.spec.ts`):** Playwright's own `toHaveScreenshot()` (no new package):
`/design` (light, dark), the admin shell with the OK status (light, dark; desktop 1280 × 800 and
phone 390 × 844), the coming-soon page of the site built with the logo (light, dark): eight
full-page pictures. **Chromium only** (the file is excluded from the Firefox project),
`animations: 'disabled'`, after `document.fonts.ready`. The version and the API's address are
written over with fixed text and the release codename is removed, rather than masked: a mask has
the size of the text under it, so a longer version number would still move what is beside it and
fail the release.
No page shows a time or a release id. The tolerance is `threshold` 0.02 and `maxDiffPixels` 10:
at Playwright's default threshold, 0.2, a change of one palette step mostly passes unnoticed, and
an allowance of 50 pixels would let the status marks disappear. Not pictured: hover and focus, the
open phone menu, the admin's warning and error states, the switch set to Light or Dark, and the public
pages at phone width.
Baselines are **made in CI on ubuntu-24.04 only** (G13): font rendering differs between your WSL
arm64 machine and CI's x64 runners, so local runs skip this file unless `CHAPELCORE_VISUAL=1`.

**Changing the look on purpose:** a separate manual workflow, `visual-baselines.yml`
(`workflow_dispatch`, on the branch picked in GitHub; it has no inputs), runs only the visual file
with `--update-snapshots`, compares once more to catch a flaky picture, and uploads the pictures
with its own upload step; you look at them and they are committed to that branch. GitHub offers a
manual workflow only once its file is on the default branch, so it reaches `dev` in a pull request
of its own, before the visual test. Merge the pull request's target branch into the branch first
(`dev`, or `main` for a hotfix), so the pictures match what is tested. (`ci.yml` has no manual trigger, and adding one would rerun
all of CI.) A failed comparison in a normal run uploads expected, actual and diff images with the
Playwright report.

**When nobody changed the look:** a Playwright update brings a new Chromium, and a runner image
update can change how text is drawn, so a PR that changed no look can turn the visual check red
(S14). `@playwright/test` gets its own Dependabot group, so it arrives alone; if its PR
fails only the visual check and the diff images show rendering noise, the baselines are remade on
that PR with the manual workflow. The ✓ / ! / ✕ glyphs come from DM Sans or are drawn in CSS, not
from a system fallback.

### 6.8 CI and deploy

- `contrast` job: the four steps of 6.2.
- `lint`, `static-analysis` and `test-js`: `@chapelcore/vue-ui`'s lint, type check and tests join
  through Turborepo; the theme package has no tasks of its own (its checks are root scripts in
  `test:scripts` and `contrast`).
- `e2e`: the new spec files; the visual file in Chromium only; one site built with the logo setting.
- New `visual-baselines.yml` (manual only; no inputs; no secrets; read-only token).
- `check:pins` covers the new packages and workflow as before. No new GitHub Action.
- **Deploy:** `deploy.yml` sets the site name and logo for both environments; `build-release.mjs`
  passes the name and logo to the admin build too; `deploy:check` requires the admin's linked
  icons and each font's license text, and `design/index.html` when the site is included. No change
  to `server.sh`.

---

## 7. Tests (written first, in each iteration)

| Layer | Where | What |
|---|---|---|
| Theme build | `scripts/build-theme.test.mjs` | tokens.json → CSS and `pairs.json`; stale files fail; palette steps never emitted; `color-scheme` in each override; bad references and missing roles refused |
| Contrast gate | `scripts/check-contrast.test.mjs` | `contrastRatio()` against known values; every rule in 6.2 step 2 (each failure kind has a fixture); the real `libby/tokens.json` and the three brand kits pass |
| Color lint | `scripts/check-colors.test.mjs` | The existing cases, updated; `accepts()` and `tokenProblem()` for every kind of property and token; every way a style gets in (`<style>`, `style` and `:style`, `v-bind`, SVG attributes, scripts); role per property (`color: var(--theme-accent)` fails, `border-color: var(--theme-accent)` passes); a misspelled or unshared `--theme-` name fails; `--chapelcore-*` outside the badge and swatch classes outside `/design` fail; `opacity`, filters and blending outside `@keyframes` and disabled rules fail; which files are checked (`isChecked()`: logos and generated theme files are exempt, an SVG in an app is not); the real Libby theme |
| Stylesheets | `scripts/theme-css.test.mjs` | Each text color in `base.css` and `components.css` sits on a background Libby's theme approves for it; every component class is styled; underlined links, the focus ring and the disabled look are there |
| Fonts | `scripts/check-fonts.test.mjs` | Every file in `SOURCES.md` exists with its SHA-256; every family folder has `OFL.txt`; every `@font-face` points at a listed file |
| Deploy | `scripts/deploy/*.test.mjs` | The admin build receives the name and logo; `deploy.yml` sets them for both environments; `deploy:check` refuses a release without the admin's icons and font licenses, or a site without `design/index.html` |
| Components | `libs/ts/vue/ui/test/` | §6.3's table; `useColorScheme()` with a stubbed `localStorage` and `matchMedia`, and without `window` |
| Admin | `apps/admin/nuxt/test/` | 1.7's tests pass unchanged in meaning (texts, roles, states); the shell (landmarks, skip link, menu button), the badge (version from `version.json`), the head script |
| Web | `apps/web/nuxt/test/` | Logo and favicons only with the setting; the name and text; the footer version; `/design` lists every color token in `tokens.json` (a token added without a swatch fails) |
| End-to-end | `e2e/tests/` | §6.7: axe in both browsers and modes, the focus and keyboard assertions, the logo files; screenshots in Chromium; 1.8's tests unchanged |

---

## 8. Who types what

As in Phase 1 (from 1.5 on): I write the tests and the plumbing (package skeletons,
configuration, CI, generated files, CSS, templates); **you type the logic** from a complete worked
example:
- 2.2: `contrastRatio()` and the pair rules (`scripts/lib/contrast.mjs`); the token-to-CSS
  function in `build-theme.mjs`; the role-per-property rule in `check-colors.mjs`.
- 2.3: the checksum comparison in `check-fonts.mjs`.
- 2.4: `useColorScheme()` and the script part of `CcField` (ids and ARIA wiring).
- 2.5: the shell's menu button, the admin's head script and `VersionBadge.vue`'s script.

CSS and templates are shown in full for review, like plumbing.

---

## 9. Iterations

Each iteration is its own branch from `dev` (`feature/phase-2-N-description`) and its own PR
(2.6 has two, §9.5).
Each checkpoint is one commit: its tests are shown, written and seen failing, then the code is
shown and written (or typed by you).

| # | Iteration | Delivers | Needs you for |
|---|---|---|---|
| 2.1 | **Docs PR** | This plan as `docs/plans/phase-2.md`; PLAN.md Phase 2 summary and decisions D22–D23 (§13) | Review; merging after `v0.1.0` |
| 2.2 | **Theme tokens + contrast gate** | `libs/shared/theme` with `libby/tokens.json` and the generated files; `contrast.mjs`, `build-theme`, `check-contrast`, the rewritten `check-colors`; the `contrast` job; CLAUDE.md step 8 and "Design system" | Typing the contrast math, the CSS writer and the property rule |
| 2.3 | **Fonts and logos** | `libs/shared/fonts/` with licenses and checksums, `fonts.css`; the 12 logo files, `NOTICE.md`, the icons; the old logo docs removed; the brand README's font item closed | Approving each font file's source (§10); the favicon preview |
| 2.4 | **`libs/ts/vue/ui`** | The package, `base.css` and `components.css`, the eight components and `useColorScheme()`, each tested | Typing `useColorScheme()` and `CcField`'s script; approving the dev dependencies |
| 2.5 | **The apps** | Site name and logo settings; the admin shell, badge, favicons and restyled status page; the web's coming-soon page and `/design`; axe and focus checks in the e2e suite; system colors leave the allow-list | Typing the menu button, head script and badge; approving `@axe-core/playwright`; looking at it in the browser |
| 2.6 | **Visual drift check** | `visual.spec.ts`, `visual-baselines.yml`, the first baselines, the Dependabot group, the runbook section | Looking at the first baselines |
| 2.7 | **Release 0.2.0** | The release PR (version, CHANGELOG), promotion to `staging` (UI check on test), promotion to `main` (Approve), tag `v0.2.0`, Phase 2 ✅ | The UI check on test and production; Approve; the tag push |

### 9.1 Iteration 2.2 checkpoints

| # | Checkpoint | You type | See it yourself |
|---|---|---|---|
| 1 | Skeleton: `libs/shared/theme/package.json`, README, `libby/tokens.json` (§4 values and the extra tokens) | — | Open `tokens.json`: every color from §4, each with its use |
| 2 | `scripts/lib/contrast.mjs`, `check-contrast.mjs` and their tests | `contrastRatio()` and the pair rules | `node scripts/check-contrast.mjs` prints every pair; change `link` to kootenai-500 and it fails with 4.15:1 |
| 3 | `build-theme.mjs` and its test; the generated `tokens.css`, `pairs.json` and swatch sheet | The token-to-CSS function | Change one value: `--check` fails until you rebuild; `tokens.css` has no `forest-500` anywhere |
| 4 | `check-colors.mjs` rewritten, its tests updated; the `contrast` job's steps | The role-per-property rule | `color: #2d6a4f` in a `.vue` style fails; `color: var(--theme-accent)` fails; `color: var(--theme-text)` passes |
| 5 | Docs: theme README, CLAUDE.md step 8, "Design system" and commands (`check:contrast`, `theme:build`), CHANGELOG; PR ready | — | Full CI-equivalent run |

### 9.2 Iteration 2.3 checkpoints

| # | Checkpoint | You type | See it yourself |
|---|---|---|---|
| 1 | Font files, `OFL.txt` per family, `SOURCES.md`, `check-fonts.mjs` and its test, `fonts.css` | The checksum comparison | A test page in the browser shows each font; change one byte and the check fails |
| 2 | The 12 logo files, `NOTICE.md`; tab and home-screen icons (PREVIEW first); the two old logo docs removed | — | The favicon preview on light and dark tabs |
| 3 | Docs: theme README (fonts, logo, notice), brand README (fonts no longer open), CHANGELOG; PR ready | — | Full CI-equivalent run |

### 9.3 Iteration 2.4 checkpoints

| # | Checkpoint | You type | See it yourself |
|---|---|---|---|
| 1 | Package skeleton: `package.json`, tsconfig, Vitest + `@vitejs/plugin-vue` + jsdom, ESLint (`eslint-plugin-vue`, `vue-eslint-parser`), a smoke test; the admin compiles one component from it, and its type check passes (S9) | — | `pnpm --filter @chapelcore/vue-ui test` runs; the admin builds with one component in it |
| 2 | `base.css`, `components.css`; `CcContainer`, `CcSection`, `CcButton`, `CcBadge` | — | A scratch page in the admin dev server shows the buttons in both modes |
| 3 | `CcCard`, `CcScripture` | — | The same page, cards with headers |
| 4 | `CcField` | Its script (ids, ARIA) | Tab through a field in error: the screen reader text in DevTools' accessibility pane |
| 5 | `useColorScheme()`, `CcSchemeSwitch` | `useColorScheme()` | Switch to Dark, reload: it stays dark; System follows your OS |
| 6 | Docs: runbook (the package), CLAUDE.md commands, CHANGELOG; PR ready | — | Full CI-equivalent run |

### 9.4 Iteration 2.5 checkpoints

| # | Checkpoint | You type | See it yourself |
|---|---|---|---|
| 1 | `@axe-core/playwright`; the accessibility spec with the focus, skip-link, landmark and logo assertions. They fail today on the missing skip link, nav landmark, menu button, focus style and logo | — | `pnpm e2e`: the new tests fail for those reasons |
| 2 | Site name and logo settings (`build-release`, `deploy.yml`, turbo, `.env.example`); `app.vue` → layout and pages in both apps | — | `pnpm deploy:build --env test` builds the admin with the name; the status page works as before |
| 3 | Admin shell: layout, sidebar, top bar, menu button, skip link, scheme switch, head script; favicons | The menu button, the head script | `localhost:3001/admin/` in both modes, no flash on reload; narrow the window: the menu button; the favicon in the tab |
| 4 | Version badge with the brand tokens and Atkinson | `VersionBadge.vue`'s script | The badge in light and dark |
| 5 | The status page restyled; 1.7's and 1.8's tests unchanged in meaning | — | Stop MariaDB, stop the API: every state still says the same words |
| 6 | Web: theme, fonts, coming-soon page with the logo setting, favicons | — | `localhost:3000` in both modes; View source still has the text |
| 7 | Web: `/design` (prerendered); system colors removed from the color check's allow-list | — | `localhost:3000/design`: every color token, font and component |
| 8 | Docs: runbook, CLAUDE.md (state, stack), CHANGELOG; PR ready | — | `pnpm e2e` green; then on test after the next promotion |

### 9.5 Iteration 2.6 checkpoints

| # | Checkpoint | You type | See it yourself |
|---|---|---|---|
| 1 | `visual-baselines.yml`, in a pull request of its own into `dev`; then `visual.spec.ts`, Playwright's screenshot settings and the Dependabot group for Playwright | — | The manual run's artifact: the first pictures |
| 2 | A second, separate workflow run gives the same pictures; the baselines committed; a deliberate one-token change on a scratch branch, in a draft pull request (CI runs for pull requests), fails with a diff image; both are then dropped | — | The diff image in the Playwright report |
| 3 | Docs: runbook "changing the look on purpose" and "a Playwright update fails the visual check", CHANGELOG; PR ready | — | Full CI run green |

The iteration's pull request is opened once the baselines are committed, so no required check is
red on it.

### 9.6 Iteration 2.7 checkpoints (release 0.2.0)

The same shape as 1.10 cp2–cp3, without the first-time production steps:

| # | Checkpoint | You do | See it yourself |
|---|---|---|---|
| 1 | Release PR into `dev`: `version.json` 0.2.0, CHANGELOG `## [0.2.0]`, PLAN.md Phase 2 ticks | Review, merge | CI green |
| 2 | `dev` → `staging`; the UI check on test (§15's list, both modes, Chrome and Firefox, a phone) | Merge; the UI check | test.libbynaz.org/admin, `/` and `/design` |
| 3 | `staging` → `main`; Approve; production check; tag `v0.2.0`; Phase 2 ✅ | Merge, Approve, check, push the tag | libbynaz.org/admin in both modes; the old site unchanged |

---

## 10. Dependencies for approval

**Nothing is added until you approve it.** Versions checked 2026-12-11 and re-checked when
installed; pnpm refuses releases less than a day old (R25).

### npm
| Package | Version | Used for | Why not built-in | Maintenance, security | License |
|---|---|---|---|---|---|
| `@axe-core/playwright` *(dev, e2e)* | 4.14.1 | runs axe in Playwright pages | Playwright has no accessibility rules; axe is the reference engine (Lighthouse and the browsers' own tools use it) | Deque Systems; monthly releases (last 2026-11-24); no open advisories | MPL-2.0 |
| `axe-core` *(dev, through the above)* | 4.14.1 | the rules engine | — | Deque; released 2026-11-16 | MPL-2.0 |
| `@vitejs/plugin-vue` *(dev, vue-ui)* | **6.1.2** (approved at 6.0.11); the lockfile keeps one copy | lets Vitest compile `.vue` files in a package without Nuxt | Vitest can't read `.vue` files; in the apps `@nuxt/test-utils` does this, the library has no Nuxt | Vue/Vite team; active | MIT |
| `eslint-plugin-vue` *(dev, vue-ui)* | **10.14.0** (approved at 10.12.1); the lockfile keeps one copy | Vue style guide rules in the library | Approved in Phase 1 (§9 there); new here as a direct dependency, since `@nuxt/eslint` is for Nuxt apps | Vue team; active | MIT |
| `vue-eslint-parser` *(dev, vue-ui)* | **10.5.1** (approved at 10.4.2), as in the lockfile | reads `.vue` files for ESLint | `eslint-plugin-vue` 10 requires it as a peer dependency | Vue team; active | MIT |
| `vue`, `vue-tsc`, `vitest`, `@vue/test-utils`, `jsdom`, `typescript`, `eslint`, `typescript-eslint`, `@types/node` | the workspace's pinned versions | the library's runtime peer, type check and tests | Approved in Phase 1 | — | MIT / Apache-2.0 |

### Font files (not npm packages, but third-party files that need the same approval)
| Files | Version | Used for | Why not built-in | Maintenance | License |
|---|---|---|---|---|---|
| Cinzel variable (TTF) | upstream at a pinned commit (no releases) | Libby display | System fonts have no Roman capitals of this kind; it is the original theme | Google Fonts project; stable since 2020 | OFL 1.1, RFN "Cinzel Decorative" |
| Lora variable, roman + italic (WOFF2) | v3.021 (2025-10-22) | Libby body, scripture | Same | Cyreal; active | OFL 1.1, RFN "Lora" |
| DM Sans variable, roman + italic (WOFF2) | upstream at a pinned commit | Libby UI, admin | Same | Google Fonts project; repository archived | OFL 1.1 |
| Atkinson Hyperlegible Next variable (WOFF2) | upstream at a pinned commit | Brand badge (D21) | Chosen for the brand for legibility | Braille Institute / Google Fonts; repository archived | OFL 1.1 |

### Tools used outside the repository
The icon PNGs are rendered with the Playwright Chromium already approved (1.8); the ICO is
packed with Python's standard library. Nothing new.

### Deliberately not added
Tailwind CSS (G4: utility classes put palette steps back in templates, the drift we are fixing;
our CSS is small) · `@nuxtjs/color-mode` (one composable does it) · `@nuxt/fonts` and Fontsource
(network at build time or subsets, §6.4) · fontTools (no conversion) · Style Dictionary (one JSON
file and a short script) · a color library such as `culori` (the WCAG formula is a few lines) ·
Storybook (D6: `/design`, component tests and screenshots cover it) · pa11y, Lighthouse (Phase 4)
· a visual testing service, or Playwright's Docker image (G13 alternative).

---

## 11. Risks

| # | Risk | Mitigation |
|---|---|---|
| S1 | Screenshots differ between your WSL arm64 machine and CI's x64 runners | Baselines are made in CI only; the visual file is skipped locally unless asked |
| S2 | Flaky screenshots (fonts loading, animations, times, the API's state) | `document.fonts.ready`, animations disabled, changing text written over, fixed viewports, Chromium only, a small tolerance; any flake is fixed before the baselines are committed |
| S3 | A component uses a token in a combination nobody approved | The role-aware lint, axe on the rendered pages in both modes and both override directions, `incomplete` contrast results failing; `/design` renders every variant so axe sees each |
| S4 | axe reports something we can't fix in Phase 2 | An exception needs a written reason in the test and your approval; there is one (§6.7) |
| S5 | Reserved Font Names (Lora, Source, maybe Atkinson) misused | Upstream files unmodified, no subsetting, renaming or converting; Source Serif waits until a screen needs it |
| S6 | The Nazarene trademark in a public repository | Committed under the style guide's local-church permission, with the handoff's fallback ready if the seal is ever questioned (removed files stay in git history); `NOTICE.md`; the logo shows only with `CHAPELCORE_SITE_LOGO=libby`, never by default and never beside another name |
| S7 | The project has no license yet, while the theme, fonts and logos each have their own terms | Each folder states its terms (OFL per font, NOTICE for the seal, brand README for ChapelCore's marks); the project license stays an open D21 item |
| S8 | Page weight from full, unsubsetted font files on shared hosting | WOFF2 where published, `swap`, each font only where used; sizes in §6.4; Lighthouse in Phase 4 |
| S9 | Nuxt compiling `.vue` source from a workspace package (transpile, type check) | Proved in 2.4 checkpoint 1 before any component is written; explicit imports only |
| S10 | The restyle (and moving the status page into `pages/`) breaks 1.7 and 1.8 tests or changes behavior | Texts, roles and states stay; tests change only where the markup must (landmarks), each change shown |
| S11 | Light and dark disagree between the theme, the brand badge, native controls and the logos | One rule for all: `prefers-color-scheme` + `data-theme` on `<html>`, with `color-scheme` set in each override; logos switched by the same selectors; the e2e checks cover each combination |
| S12 | The 0.1.0 tag slips (certificate renewals, R54), and with it the docs PR | Nothing in Phase 2 merges before the tag; work continues on local branches meanwhile, rebased onto `dev` after the tag |
| S13 | Moving the site name into the admin and both environments changes what 1.8's tests and the deploy checks expect | The tests and `deploy.yml` change in the same checkpoint (2.5 cp2), shown first; the test UI check repeats it |
| S14 | A Playwright or runner-image update fails the visual check on a PR that changed no look ("never merge on red") | Playwright in its own Dependabot group; baselines remade on that PR with the manual workflow after looking at the diffs; no system-font glyphs in the screenshots. A runner image change can turn a promotion PR red too; it can't carry a commit, so new baselines go through `dev` (a hotfix PR takes them on its own branch) |

---

## 12. CI

| Job | Change |
|---|---|
| `contrast` | Three steps in 2.2, four from 2.3 (6.2), instead of `check-colors` alone; still no install |
| `lint`, `static-analysis`, `test-js` | Include `@chapelcore/vue-ui` (its lint, type check and tests) through Turborepo; the jobs themselves are unchanged |
| `e2e` | Accessibility and visual specs; one site built with the logo setting |
| `contract` | Its test release archive is built with Libby's name and logo, as a deploy is |
| `visual-baselines.yml` (new, manual only) | Remakes the baselines on the branch picked in GitHub and uploads them |
| Deploy | Site name and logo for both environments; `deploy:check` requires the admin's icons, the font licenses and `/design` |

Required checks: unchanged names, so no ruleset edit. The new manual workflow isn't a required
check.

## 13. Docs, in the iteration whose code they describe

CLAUDE.md step 11: docs describe what the code does, so each change lands with its code.

1. **2.1 (docs PR):** this plan as `docs/plans/phase-2.md`; PLAN.md Phase 2 links it, names the
   iterations (2.1–2.7), and (per G11) says where `/design` lives; PLAN.md §2's layout tree gains
   `libs/shared/fonts/`, and Phase 4 notes that `/design` goes live with the site; PLAN.md decisions **D22** (the theme is
   plain CSS with semantic tokens generated from one JSON file per theme, no Tailwind; G4, G5) and
   **D23** (fonts self-hosted from unmodified upstream files, no Google Fonts; G7, G8). D21's open
   "font files" item points at D23.
2. **2.2:** CLAUDE.md step 8 (the contrast gate replaces the system-color rule), "Design system"
   (`libs/shared/theme/libby/tokens.json` becomes the authority instead of the archive path), the
   commands table (only commands that have been run); the theme README.
3. **2.3:** brand README "Status" and "Open items" (fonts); the old logo docs removed; the theme
   README (fonts, logo, notice), CLAUDE.md, `development.md`, README.md, PLAN.md and the CHANGELOG.
4. **2.4–2.6:** `docs/runbooks/development.md` (the components package, the visual baselines);
   CLAUDE.md state and stack lines.

## 14. Help articles and runbooks

No help articles (they start with Phase 3). Runbooks: `development.md` (theme build, the gate's
output, the components package, remaking visual baselines); the theme README (rebranding).

## 15. Done when (0.2.0)

- [ ] The `contrast` job's four steps pass for Libby's theme and the brand kits, in light and dark
- [ ] The e2e suite's axe and focus checks pass on every page, in Chromium and Firefox, light and dark
- [ ] The visual comparison runs on every PR against committed baselines
- [ ] Every `libs/ts/vue/ui` component has tests, and `/design` shows each in every variant
- [ ] The admin shell, badge and favicons verified by you on test, in both modes, in Chrome,
      Firefox and on a phone; then live on `libbynaz.org/admin`
- [ ] The coming-soon page with the church logo and `/design` verified on test (production gets them with the Phase 4 cutover, G11)
- [ ] Font licenses and the Nazarene notice in the repository; the old logo docs removed
- [ ] CHANGELOG, `version.json` 0.2.0, tag `v0.2.0`, Phase 2 ✅ in PLAN.md; the old site unchanged

## 16. Decisions

Answered by the owner on 2026-12-11: every recommendation except G12, where the alternative was
chosen for now, and Q1, where no credit line is used. The waves' artist, commissioned for this
logo, agreed to their use, and the friend agreed to the use of the open-circle layout.

| # | Decision | Recommendation | Alternatives | Owner, 2026-12-11 |
|---|---|---|---|---|
| **G1** | Palette | Restore the original five families exactly, all 11 steps; drop the archive's values | Keep the archive's golds (duller) or its darker charcoals | ✅ Recommendation |
| **G2** | A red for errors | Add **Ember** (4 steps, §4.1) | No red: errors in text and icons only (weaker, unusual) | ✅ Recommendation |
| **G3** | Surfaces | Light: page stone-100, cards stone-50 with a border; dark: page charcoal-800, cards charcoal-700 (§4.2) | Light cards pure white (the archive's); dark page charcoal-900 | ✅ Recommendation |
| **G4** | CSS approach | Plain CSS with `--theme-*` tokens and `cc-` classes, **no Tailwind** (D22) | Tailwind v4 as in the archive, limited to semantic utilities | ✅ Recommendation |
| **G5** | Token source | `tokens.json` → generated `tokens.css` and `pairs.json`; palette not emitted as variables | Hand-written CSS checked by parsing | ✅ Recommendation |
| **G6** | Contrast gate | §6.2: pairs from `on` lists (text 4.5, ui 3); a role-aware color lint; axe's `incomplete` contrast results fail; same job name | A lint that allows any theme token in any property (simpler, lets gold text through) | ✅ Recommendation |
| **G7** | Fonts | **Self-hosted** upstream files, unmodified (Cinzel as its TTF), no subsetting (D23). Source Serif 4 waits for a screen that uses it | Google Fonts (privacy, not pinned, flaky tests); Fontsource packages (subsets vs. reserved names) | ✅ Recommendation |
| **G8** | Font home | One folder, `libs/shared/fonts/`, for the theme's and the brand's fonts, so the brand folder keeps its "generated files only" rule | Libby's fonts inside the theme and Atkinson inside the brand folder (that folder's rule then changes) | ✅ Recommendation |
| **G9** | Dark mode | Follow the system; a System / Light / Dark switch in the admin and on `/design`, remembered in `localStorage`; the public pages follow the system only | A switch on every public page too (needs the inline script there as well) | ✅ Recommendation |
| **G10** | The admin's look | Libby's theme; the ChapelCore brand only in the badge and the favicon | The admin in the ChapelCore brand (it's our product screen); then the church theme is public-site only | ✅ Recommendation |
| **G11** | `/design` on production | **C: test only for now**; production gets the web with the cutover (Phase 4); PLAN's done line becomes "`/admin` on prod, `/design` on test" | **A:** deploy the web to production with two new entries in `public_html` (`design`, plus its assets under a folder name other than `_nuxt`, which the old site already uses), more risk to the live old site (R7, R53). **B:** put the design page in the admin at `/admin/design/` (already deployed; no hosting change) | ✅ Recommendation |
| **G12** | Logo home and permission | `libs/shared/theme/libby/logo/` with `NOTICE.md`; only the files without the official logo until the General Secretary agrees; favicons from the plain seal | Commit the full seal now, relying on the style guide's local-church permission | ✅ **Alternative:** the full seal is committed now; icons as in §6.6 |
| **G13** | Visual baselines | CI-made, Chromium only, a small tolerance, remade with a manual workflow | Also Firefox (twice the pictures and flakes); Playwright's Docker image pinned by digest (steadier rendering, but a new image to approve and update) | ✅ Recommendation |
| **G14** | Accessibility rules | axe, WCAG 2.0–2.2 A and AA plus landmark best practices, zero violations, `incomplete` contrast failing, both browsers and modes; explicit focus assertions | Chromium only | ✅ Recommendation |
| **G15** | Components package | `.vue` source compiled by the apps; no library build | A Vite library build (another config and output to keep in sync) | ✅ Recommendation |
| **G16** | Site name and logo | `deploy.yml` names "Libby Church of the Nazarene" for test and production, the admin gets the name too, and a `CHAPELCORE_SITE_LOGO=libby` setting shows the logo | The logo always on in Libby's theme (it would also show in CI builds named "ChapelCore") | ✅ Recommendation |
| **Q1** | The artwork's rights and credit: what may `NOTICE.md` say about the artwork, with the agreement of the artist who drew the waves and the friend whose layout was used? | All rights reserved by Libby Church of the Nazarene | A credit line naming them | ✅ No credit line ("No need for credits on anything"); `NOTICE.md` says the artwork isn't covered by the repository's license (§6.6); the waves' artist and the friend agreed to the artwork's use |

Sources for the font licenses: each project's `OFL.txt` in `google/fonts` and upstream
(`adobe-fonts/source-serif` LICENSE.md for "Source"), and the OFL FAQ on web fonts and reserved
names (openfontlicense.org).
