<!--
  app.vue — the web's coming-soon placeholder page.
  Why: phase-1.md §6.5: until Phase 2, the public site is one page, "site name — new website
  coming soon", with the version in the footer. The name is the build setting
  CHAPELCORE_SITE_NAME (ChapelCore when unset, E5) and the version comes from version.json,
  so neither is hardcoded.
  How it connects: Nuxt prerenders it to static HTML (`nuxt generate`), so the text shows
  without JavaScript; 1.9 deploys it to test only. No styles: the browser's own colors (E6).
  Tested by test/nuxt/app.test.ts.
-->
<script setup lang="ts">
const { siteName } = useRuntimeConfig().public;
</script>

<template>
  <main>
    <h1>{{ siteName }}</h1>
    <p>New website coming soon.</p>
  </main>
  <footer>
    <p>Version {{ buildInfo.version }}</p>
  </footer>
</template>
