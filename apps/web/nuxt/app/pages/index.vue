<!--
  pages/index.vue — the web's coming-soon placeholder page.
  Why: phase-1.md §6.5: a placeholder until the new site is built: "site name — new website
  coming soon", with the version in the footer. The name is the build setting
  CHAPELCORE_SITE_NAME (ChapelCore when unset, E5) and the version comes from version.json,
  so neither is hardcoded.
  A build with the church's logo setting shows its seal above the name (phase-2.md §6.5): two
  <img> elements, light and dark, of which site.css shows one, with an empty alt because the
  name is right below.
  How it connects: app.vue shows this page at /, and Nuxt prerenders it to static HTML
  (`nuxt generate`), so it shows without JavaScript. It is deployed to test only. The theme's
  stylesheets and app/assets/css/site.css give its look; `#church-logo` is the logo the build
  was made with, or none. Tested by test/nuxt/home-page.test.ts and home-page-logo.test.ts.
-->
<script setup lang="ts">
import CcContainer from '@chapelcore/vue-ui/components/CcContainer.vue';
import { churchLogo } from '#church-logo';

const { siteName } = useRuntimeConfig().public;
</script>

<template>
  <div class="coming-soon">
    <!-- A page has one root element. A <div> is no landmark, so <footer> stays the page's own. -->
    <CcContainer as="main" class="coming-soon__main">
      <!-- width and height are the file's own proportions, so the text below doesn't jump. -->
      <template v-if="churchLogo">
        <img
          class="church-seal church-seal--light"
          :src="churchLogo.light"
          alt=""
          width="256"
          height="263"
        />
        <img
          class="church-seal church-seal--dark"
          :src="churchLogo.dark"
          alt=""
          width="256"
          height="263"
        />
      </template>
      <h1>{{ siteName }}</h1>
      <p>New website coming soon.</p>
    </CcContainer>
    <footer class="coming-soon__footer">
      <p>Version {{ buildInfo.version }}</p>
    </footer>
  </div>
</template>
