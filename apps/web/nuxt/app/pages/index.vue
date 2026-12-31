<!--
  pages/index.vue — the web's coming-soon placeholder page.
  Why: phase-1.md §6.5: a placeholder until the new site is built: "site name — new website
  coming soon", with the version in the footer. The name is the build setting
  CHAPELCORE_SITE_NAME (ChapelCore when unset, E5) and the version comes from version.json,
  so neither is hardcoded.
  How it connects: app.vue shows this page at /, and Nuxt prerenders it to static HTML
  (`nuxt generate`), so the text shows without JavaScript. It is deployed to test only. No
  styles: the browser's own colors (E6). Tested by test/nuxt/home-page.test.ts.
-->
<script setup lang="ts">
const { siteName } = useRuntimeConfig().public;
</script>

<template>
  <div>
    <!-- A page has one root element. A <div> is no landmark, so <footer> stays the page's own. -->
    <main>
      <h1>{{ siteName }}</h1>
      <p>New website coming soon.</p>
    </main>
    <footer>
      <p>Version {{ buildInfo.version }}</p>
    </footer>
  </div>
</template>
