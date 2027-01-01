<!--
  app.vue — the web's root component.
  Why: phase-2.md §6.5: the site has pages, one file each.
  How it connects: Nuxt shows the page for the address (app/pages/) here, and prerenders each
  to static HTML. A fatal error shows error.vue instead. Tested by test/nuxt/app.test.ts.
-->
<template>
  <NuxtPage />
</template>
