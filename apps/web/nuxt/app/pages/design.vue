<!--
  pages/design.vue — the design page: the theme's colors, fonts and components, and its logos.
  Why: phase-2.md §6.5: one page where every color token, font and component can be seen in
  light and dark, so a change to the theme or a stylesheet is easy to judge.
  How it connects: app.vue shows it at /design, which nuxt.config.ts lists for prerendering since
  no page links to it; it is not indexed. The lists come from the theme's tokens.json and
  pairs.json, the palette's colors from the generated swatches.css, and the logos from
  `#church-logo-variants`, which holds none in a build without the logo setting. A color chosen in code
  can't be checked, so each color token has its own `.design-token--<name>` rule below, and
  test/unit/design-tokens.test.ts fails for a token or a font without one. Tested by
  test/nuxt/design-page.test.ts and design-page-logo.test.ts.
-->
<script setup lang="ts">
import '@chapelcore/theme/libby/swatches.css';
import pairsFile from '@chapelcore/theme/libby/pairs.json';
import tokens from '@chapelcore/theme/libby/tokens.json';
import CcBadge from '@chapelcore/vue-ui/components/CcBadge.vue';
import CcButton from '@chapelcore/vue-ui/components/CcButton.vue';
import CcCard from '@chapelcore/vue-ui/components/CcCard.vue';
import CcContainer from '@chapelcore/vue-ui/components/CcContainer.vue';
import CcField from '@chapelcore/vue-ui/components/CcField.vue';
import CcSchemeSwitch from '@chapelcore/vue-ui/components/CcSchemeSwitch.vue';
import CcScripture from '@chapelcore/vue-ui/components/CcScripture.vue';
import CcSection from '@chapelcore/vue-ui/components/CcSection.vue';
import { churchLogoNote, churchLogoVariants } from '#church-logo-variants';

interface ColorToken {
  readonly light: string;
  readonly dark: string;
  readonly role: string;
  readonly use: string;
  readonly on?: readonly string[];
}

const { siteName } = useRuntimeConfig().public;
const heading = `${siteName} design system`;

// The page keeps its own `noindex`, whatever the rest of the site says.
useHead({ title: heading, meta: [{ name: 'robots', content: 'noindex' }] });

const palette = Object.entries<string | Record<string, string>>(tokens.palette).map(
  ([family, steps]) => ({
    family,
    colors:
      typeof steps === 'string'
        ? [{ name: family, step: family, hex: steps }]
        : Object.entries(steps).map(([step, hex]) => ({ name: `${family}-${step}`, step, hex })),
  }),
);

// A token's sample sits on the first background it is approved for; a decorative one has none.
const colorTokens = Object.entries<ColorToken>(tokens.color).map(([name, token]) => ({
  name,
  ...token,
  sampleOn: token.on?.[0] ?? 'surface-raised',
}));

// The weights the stylesheets set each font in, and its italic. Cinzel has none.
const fontStyles: Record<string, { readonly note: string; readonly styles: readonly string[] }> = {
  display: { note: 'Weight 600, as headings use it. No italic.', styles: ['semibold'] },
  body: { note: 'Weight 400, roman and italic.', styles: ['regular', 'italic'] },
  ui: {
    note: 'Weights 400, 500 and 600, and italic.',
    styles: ['regular', 'medium', 'semibold', 'italic'],
  },
};

const fonts = Object.entries(tokens.font).map(([name, stack]) => ({
  name,
  stack,
  family: (stack.split(',')[0] ?? '').replaceAll("'", ''),
  ...(fontStyles[name] ?? { note: 'Weight 400.', styles: ['regular'] }),
}));

const buttonVariants = [
  { variant: 'primary', label: 'Primary' },
  { variant: 'secondary', label: 'Secondary' },
  { variant: 'ghost', label: 'Ghost' },
] as const;

const badgeTones = [
  { tone: 'forest', label: 'Forest' },
  { tone: 'teal', label: 'Teal' },
  { tone: 'gold', label: 'Gold' },
  { tone: 'danger', label: 'Danger' },
] as const;

const ministries = [
  { value: '', label: 'Choose a ministry' },
  { value: 'children', label: 'Children' },
  { value: 'youth', label: 'Youth' },
  { value: 'worship', label: 'Worship' },
];

// What the sample fields hold. Nothing on this page is sent anywhere.
const person = ref('');
const email = ref('');
const message = ref('');
const ministry = ref('');
const wrongEmail = ref('name@');
const locked = ref('Not editable');

// The panels are the theme's page background in each scheme, as fixed swatch colors.
const logoGroups = [
  {
    on: 'light',
    title: 'For light backgrounds',
    panel: `cc-design-swatch-${tokens.color.surface.light}`,
  },
  {
    on: 'dark',
    title: 'For dark backgrounds',
    panel: `cc-design-swatch-${tokens.color.surface.dark}`,
  },
].map((group) => ({
  ...group,
  logos: churchLogoVariants.filter((logo) => logo.on === group.on),
}));

const sections = [
  { id: 'palette', title: 'Palette' },
  { id: 'tokens', title: 'Color tokens' },
  { id: 'pairs', title: 'Contrast' },
  { id: 'fonts', title: 'Fonts' },
  { id: 'components', title: 'Components' },
  ...(churchLogoVariants.length > 0 ? [{ id: 'logos', title: 'Logos' }] : []),
];
</script>

<template>
  <div class="design">
    <!-- A page has one root element, and a <div> is no landmark. -->
    <CcContainer as="header" class="design-header">
      <h1>{{ heading }}</h1>
      <p>The colors, fonts and components of this site.</p>
      <CcSchemeSwitch />
      <nav aria-label="On this page">
        <ul class="design-contents">
          <li v-for="section in sections" :key="section.id">
            <a :href="`#${section.id}`">{{ section.title }}</a>
          </li>
        </ul>
      </nav>
    </CcContainer>

    <CcContainer as="main" class="design-main">
      <section aria-labelledby="palette">
        <h2 id="palette">Palette</h2>
        <p>
          The raw colors. Pages and components never use them directly, only the color tokens below.
        </p>
        <template v-for="group in palette" :key="group.family">
          <h3 class="design-family">{{ group.family }}</h3>
          <ul class="design-swatches">
            <li v-for="color in group.colors" :key="color.name" :data-swatch="color.name">
              <span
                class="design-chip"
                :class="`cc-design-swatch-${color.name}`"
                aria-hidden="true"
              />
              <span>{{ color.step }}</span>
              <span class="design-muted">{{ color.hex }}</span>
            </li>
          </ul>
        </template>
      </section>

      <section aria-labelledby="tokens">
        <h2 id="tokens">Color tokens</h2>
        <p>The names components use. Each has a light and a dark color.</p>
        <div class="design-scroll" tabindex="0" role="group" aria-label="Color token table">
          <table class="design-table">
            <thead>
              <tr>
                <th scope="col">Sample</th>
                <th scope="col">Token</th>
                <th scope="col">Role</th>
                <th scope="col">Light</th>
                <th scope="col">Dark</th>
                <th scope="col">Use</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="token in colorTokens" :key="token.name" :data-token="token.name">
                <td>
                  <span
                    v-if="token.role === 'background'"
                    class="design-sample"
                    :class="`design-token--${token.name}`"
                    aria-hidden="true"
                  />
                  <span
                    v-else-if="token.role === 'text'"
                    class="design-sample"
                    :class="[`design-token--${token.name}`, `design-token--${token.sampleOn}`]"
                    >Aa</span
                  >
                  <span
                    v-else
                    class="design-sample design-sample--line"
                    :class="[`design-token--${token.name}`, `design-token--${token.sampleOn}`]"
                    aria-hidden="true"
                  />
                </td>
                <th scope="row">{{ token.name }}</th>
                <td>{{ token.role }}</td>
                <td>{{ token.light }}</td>
                <td>{{ token.dark }}</td>
                <td class="design-use">{{ token.use }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="pairs">
        <h2 id="pairs">Contrast</h2>
        <p>
          Every approved pair with its WCAG 2.x contrast ratio. Text needs 4.5:1; control borders,
          the focus ring and the current-item marker need 3:1. The samples follow the scheme.
        </p>
        <div class="design-scroll" tabindex="0" role="group" aria-label="Contrast table">
          <table class="design-table">
            <thead>
              <tr>
                <th scope="col">Sample</th>
                <th scope="col">Pair</th>
                <th scope="col">Needs</th>
                <th scope="col">Light</th>
                <th scope="col">Dark</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="pair in pairsFile.pairs"
                :key="`${pair.foreground} on ${pair.background}`"
                :data-pair="`${pair.foreground} on ${pair.background}`"
              >
                <td>
                  <span
                    v-if="pair.role === 'text'"
                    class="design-sample"
                    :class="[
                      `design-token--${pair.foreground}`,
                      `design-token--${pair.background}`,
                    ]"
                    >Aa</span
                  >
                  <span
                    v-else
                    class="design-sample design-sample--line"
                    :class="[
                      `design-token--${pair.foreground}`,
                      `design-token--${pair.background}`,
                    ]"
                    aria-hidden="true"
                  />
                </td>
                <th scope="row">{{ pair.foreground }} on {{ pair.background }}</th>
                <td>{{ pair.minimum }}:1</td>
                <td>{{ pair.light.toFixed(2) }}:1</td>
                <td>{{ pair.dark.toFixed(2) }}:1</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="fonts">
        <h2 id="fonts">Fonts</h2>
        <div v-for="font in fonts" :key="font.name" class="design-block" :data-font="font.name">
          <h3>{{ font.family }} ({{ font.name }})</h3>
          <p
            v-for="style in font.styles"
            :key="style"
            class="design-specimen"
            :class="[`design-font--${font.name}`, `design-specimen--${style}`]"
          >
            Sphinx of black quartz, judge my vow. 0123456789
          </p>
          <p class="design-muted">{{ font.note }} {{ font.stack }}</p>
        </div>
      </section>

      <section aria-labelledby="components">
        <h2 id="components">Components</h2>

        <h3>Buttons (CcButton)</h3>
        <div v-for="button in buttonVariants" :key="button.variant" class="design-row">
          <CcButton :variant="button.variant">{{ button.label }} button</CcButton>
          <CcButton :variant="button.variant" href="#components">{{ button.label }} link</CcButton>
          <CcButton :variant="button.variant" disabled>{{ button.label }}, disabled</CcButton>
          <CcButton :variant="button.variant" href="#components" disabled>
            {{ button.label }} link, disabled
          </CcButton>
        </div>

        <h3>Badges (CcBadge)</h3>
        <div class="design-row">
          <CcBadge v-for="badge in badgeTones" :key="badge.tone" :tone="badge.tone">
            {{ badge.label }}
          </CcBadge>
        </div>

        <h3>Cards (CcCard)</h3>
        <div class="design-cards">
          <CcCard>
            <p>A card without a title.</p>
            <p><a href="#components">A link in a card</a></p>
          </CcCard>
          <CcCard title="Titled card" as="h4">
            <p>The title sits in a colored band.</p>
            <CcButton variant="secondary">Card button</CcButton>
          </CcCard>
          <CcCard title="Featured card" as="h4" featured>
            <p>A gold rule on top and a deeper shadow.</p>
          </CcCard>
          <CcCard featured>
            <p>A featured card without a title.</p>
          </CcCard>
        </div>

        <h3>Scripture (CcScripture)</h3>
        <CcScripture
          :quote="'I will lift up mine eyes unto the hills, from whence cometh my help.\nMy help cometh from the LORD, which made heaven and earth.'"
          reference="Psalm 121:1–2 (KJV)"
        />

        <h3>Form fields (CcField)</h3>
        <p>Samples only: nothing you type here is sent anywhere.</p>
        <div class="design-fields">
          <CcField v-model="person" label="Name" hint="First and last name." autocomplete="off" />
          <CcField
            v-model="email"
            label="Email"
            type="email"
            placeholder="name@example.org"
            required
            autocomplete="off"
          />
          <CcField v-model="message" label="Message" type="textarea" autocomplete="off" />
          <CcField v-model="ministry" label="Ministry" type="select" :options="ministries" />
          <CcField
            v-model="wrongEmail"
            label="Email with an error"
            type="email"
            error="Enter an email address, such as name@example.org."
            autocomplete="off"
          />
          <CcField v-model="locked" label="Disabled field" disabled />
        </div>

        <h3>Layout (CcSection and CcContainer)</h3>
        <CcSection as="div" class="design-outline">
          <CcContainer class="design-outline">
            <p>
              CcSection adds the space above and below. CcContainer pads the sides and limits the
              width; this page already sits in one, so here it fills the space.
            </p>
          </CcContainer>
        </CcSection>

        <h3>Color scheme switch (CcSchemeSwitch)</h3>
        <p>The switch is at the top of this page.</p>
      </section>

      <section v-if="churchLogoVariants.length > 0" aria-labelledby="logos">
        <h2 id="logos">Logos</h2>
        <p>
          Each file on the background it is drawn for; the switch doesn't change these panels.
          {{ churchLogoNote }}
        </p>
        <template v-for="group in logoGroups" :key="group.on">
          <h3>{{ group.title }}</h3>
          <ul class="design-logos">
            <li v-for="logo in group.logos" :key="`${logo.form} ${logo.version}`">
              <figure>
                <div class="design-panel" :class="group.panel">
                  <img :src="logo.src" :alt="siteName" :width="logo.width" :height="logo.height" />
                </div>
                <figcaption>{{ logo.form }}, {{ logo.version }}</figcaption>
              </figure>
            </li>
          </ul>
        </template>
      </section>
    </CcContainer>
  </div>
</template>

<style scoped>
.design {
  padding-bottom: var(--theme-space-16);
  font-family: var(--theme-font-ui);
}

.design-header {
  padding-top: var(--theme-space-8);
}

/* A long church name wraps in lines of even length, and a long word wraps inside the page. */
.design h1 {
  text-wrap: balance;
}

.design :is(h1, h2, h3) {
  overflow-wrap: anywhere;
}

.design-contents {
  display: flex;
  flex-wrap: wrap;
  gap: var(--theme-space-2) var(--theme-space-5);
  margin: var(--theme-space-6) 0 0;
  padding: 0;
  list-style: none;
}

.design-main section {
  margin-top: var(--theme-space-12);
}

.design-family {
  text-transform: capitalize;
}

.design-muted {
  color: var(--theme-text-muted);
  font-size: var(--theme-text-xs);
  line-height: var(--theme-text-xs-line-height);
}

.design-swatches,
.design-logos {
  display: grid;
  gap: var(--theme-space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.design-swatches {
  grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr));
}

.design-swatches li {
  display: flex;
  flex-direction: column;
  font-size: var(--theme-text-sm);
}

/* A color sample keeps its color in forced-colors mode and on paper. */
.design-chip,
.design-sample,
.design-panel {
  forced-color-adjust: none;
  print-color-adjust: exact;
}

.design-chip {
  height: var(--theme-space-12);
  border: 1px solid var(--theme-border-control);
  border-radius: var(--theme-radius-md);
}

/* A table wider than the screen scrolls in its own box, which takes focus so keys reach it. */
.design-scroll {
  overflow-x: auto;
}

.design-table {
  border-spacing: 0;
  background: var(--theme-surface-raised);
  font-size: var(--theme-text-sm);
  line-height: var(--theme-text-sm-line-height);
  text-align: start;
}

.design-table th,
.design-table td {
  padding: var(--theme-space-2) var(--theme-space-3);
  border-bottom: 1px solid var(--theme-border);
  text-align: start;
  white-space: nowrap;
}

.design-table .design-use {
  min-width: 16rem;
  white-space: normal;
}

/* Paper can't scroll, so there the tables wrap. */
@media print {
  .design-scroll {
    overflow: visible;
  }

  .design-table th,
  .design-table td {
    overflow-wrap: anywhere;
    white-space: normal;
  }

  .design-table .design-use {
    min-width: 0;
  }
}

.design-sample {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--theme-space-12);
  height: var(--theme-space-8);
  border: 1px solid var(--theme-border-control);
  border-radius: var(--theme-radius-md);
  vertical-align: middle;
}

.design-sample--line {
  border-width: 3px;
}

/* One rule for each color token, each in the property its role takes. */
.design-token--surface {
  background: var(--theme-surface);
}
.design-token--surface-raised {
  background: var(--theme-surface-raised);
}
.design-token--topbar-bg {
  background: var(--theme-topbar-bg);
}
.design-token--ghost-hover-bg {
  background: var(--theme-ghost-hover-bg);
}
.design-token--text {
  color: var(--theme-text);
}
.design-token--text-muted {
  color: var(--theme-text-muted);
}
.design-token--placeholder {
  color: var(--theme-placeholder);
}
.design-token--link {
  color: var(--theme-link);
}
.design-token--link-hover {
  color: var(--theme-link-hover);
}
.design-token--nav-current-text {
  color: var(--theme-nav-current-text);
}
.design-token--nav-current-marker {
  border-color: var(--theme-nav-current-marker);
}
.design-token--primary {
  background: var(--theme-primary);
}
.design-token--primary-hover {
  background: var(--theme-primary-hover);
}
.design-token--on-primary {
  color: var(--theme-on-primary);
}
.design-token--secondary-text {
  color: var(--theme-secondary-text);
}
.design-token--card-header-bg {
  background: var(--theme-card-header-bg);
}
.design-token--card-header-text {
  color: var(--theme-card-header-text);
}
.design-token--accent {
  border-color: var(--theme-accent);
}
.design-token--accent-text {
  color: var(--theme-accent-text);
}
.design-token--scripture-bg {
  background: var(--theme-scripture-bg);
}
.design-token--border {
  border-color: var(--theme-border);
}
.design-token--border-control {
  border-color: var(--theme-border-control);
}
.design-token--focus {
  border-color: var(--theme-focus);
}
.design-token--danger {
  color: var(--theme-danger);
}
.design-token--danger-bg {
  background: var(--theme-danger-bg);
}
.design-token--selection-bg {
  background: var(--theme-selection-bg);
}
.design-token--selection-text {
  color: var(--theme-selection-text);
}
.design-token--badge-forest-bg {
  background: var(--theme-badge-forest-bg);
}
.design-token--badge-forest-text {
  color: var(--theme-badge-forest-text);
}
.design-token--badge-teal-bg {
  background: var(--theme-badge-teal-bg);
}
.design-token--badge-teal-text {
  color: var(--theme-badge-teal-text);
}
.design-token--badge-gold-bg {
  background: var(--theme-badge-gold-bg);
}
.design-token--badge-gold-text {
  color: var(--theme-badge-gold-text);
}

.design-block {
  margin-bottom: var(--theme-space-6);
}

.design-specimen {
  margin: 0;
  font-size: var(--theme-text-2xl);
  line-height: var(--theme-text-2xl-line-height);
  overflow-wrap: break-word;
}

.design-specimen--regular {
  font-weight: 400;
}

.design-specimen--medium {
  font-weight: 500;
}

.design-specimen--semibold {
  font-weight: 600;
}

.design-specimen--italic {
  font-style: italic;
}

.design-font--display {
  font-family: var(--theme-font-display);
}
.design-font--body {
  font-family: var(--theme-font-body);
}
.design-font--ui {
  font-family: var(--theme-font-ui);
}

.design-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--theme-space-3);
  margin-bottom: var(--theme-space-3);
}

/* One column on a narrow screen, so no card is squeezed. */
.design-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
  gap: var(--theme-space-6);
}

.design-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr));
  gap: var(--theme-space-4);
  align-items: start;
}

.design-outline {
  border: 1px dashed var(--theme-border-control);
}

.design-logos {
  grid-template-columns: repeat(auto-fill, minmax(min(11rem, 100%), 1fr));
}

.design-logos figure {
  margin: 0;
}

/* The space around each file is more than the seal's clear space needs. */
.design-panel {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 16rem;
  padding: var(--theme-space-6);
  border: 1px solid var(--theme-border);
  border-radius: var(--theme-radius-xl);
}

/* Never narrower than 96px, below which the Bible and cross can't be read (§6.5). */
.design-panel img {
  width: clamp(96px, 100%, 12rem);
  height: auto;
}
</style>
