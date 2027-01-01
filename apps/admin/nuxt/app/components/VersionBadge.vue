<!--
  VersionBadge.vue — which ChapelCore release this admin is: the symbol and "ChapelCore <version>".
  Why: phase-2.md §6.5: the admin wears the church's theme; ChapelCore's own brand shows only in
  this pill (and the favicon), on the brand's surface, so its words are checked against that.
  How it connects: layouts/default.vue puts it in the top bar. The version is buildInfo's, read
  from version.json (app/utils/build-info.ts). The --chapelcore-* colors and font stack come from
  the graphite kit (libs/shared/brand/graphite/), and Atkinson Hyperlegible Next from
  libs/shared/fonts/. Which of the two symbols shows follows the same selectors as the colors.
  Below 64rem the name is hidden from sight and only the number shows, so the top bar stays low;
  the name is still read aloud. In forced colors the pill keeps the brand's colors.
  Tested by test/nuxt/version-badge.test.ts, e2e/tests/admin.spec.ts and accessibility.spec.ts.
-->
<script setup lang="ts">
import symbolDark from '../../../../../libs/shared/brand/graphite/logo/chapelcore-symbol-dark.svg';
import symbolLight from '../../../../../libs/shared/brand/graphite/logo/chapelcore-symbol-light.svg';

const { version } = buildInfo;
</script>

<template>
  <p class="version-badge">
    <!-- Both are on the page and the styles show one: the switch sets data-theme, which a
         <picture> source can't see. -->
    <img class="version-badge__light" :src="symbolLight" alt="" width="21" height="20" />
    <img class="version-badge__dark" :src="symbolDark" alt="" width="21" height="20" />
    <span><span class="version-badge__name">ChapelCore</span> {{ version }}</span>
  </p>
</template>

<!-- The brand's custom properties, with their dark values under the same selectors as the theme's. -->
<style src="../../../../../libs/shared/brand/graphite/tokens.css"></style>

<style scoped>
@font-face {
  font-family: 'Atkinson Hyperlegible Next';
  src: url('../../../../../libs/shared/fonts/atkinson-hyperlegible-next/AtkinsonHyperlegibleNext[wght].woff2')
    format('woff2');
  font-style: normal;
  font-weight: 200 800;
  font-display: swap;
}

/* The padding and the gap are wider than the keystone is high, the logo's clear space. */
.version-badge {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--theme-space-2);
  margin: 0;
  padding: var(--theme-space-1-5) var(--theme-space-3) var(--theme-space-1-5) var(--theme-space-2);
  border: 1px solid var(--chapelcore-border);
  border-radius: var(--theme-radius-full);
  background: var(--chapelcore-surface);
  color: var(--chapelcore-text-muted);
  font-family: var(--chapelcore-font-ui);
  font-size: var(--theme-text-sm);
  line-height: var(--theme-text-sm-line-height);
  white-space: nowrap;
}

/* A narrower bar has room for the symbol and the number. The name is hidden from sight, as the
   scheme switch's legend is, and still read aloud. */
@media not all and (min-width: 64rem) {
  .version-badge__name {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

/* Forced colors would replace the pill's background but not the pictures in it, and the arch
   could then vanish into the new one. */
@media (forced-colors: active) {
  .version-badge {
    forced-color-adjust: none;
  }
}

/* In rem, so the symbol grows with the text when the reader sets a larger font. */
.version-badge img {
  width: auto;
  height: var(--theme-space-5);
}

.version-badge__dark {
  display: none;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) .version-badge__light {
    display: none;
  }

  :root:not([data-theme='light']) .version-badge__dark {
    display: inline;
  }
}

:root[data-theme='dark'] .version-badge__light {
  display: none;
}

:root[data-theme='dark'] .version-badge__dark {
  display: inline;
}
</style>
